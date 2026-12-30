/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE). */

#include "engine.hpp"

#include <algorithm>
#include <cmath>
#include <iostream>
#include <numeric>
#include <stdexcept>

#include "registry.hpp"

namespace
{
  const double PI = 3.14159265358979323846;

  //! Largest eigenvalue of the symmetric matrix {xx, xy, xz, yy, yz, zz}
  double largest_eigenvalue(const double m[6])
  {
    double q = (m[0] + m[3] + m[5])/3.0, off = m[1]*m[1] + m[2]*m[2] + m[4]*m[4];
    double a = m[0] - q, b = m[3] - q, c = m[5] - q;
    double p = std::sqrt((a*a + b*b + c*c + 2.0*off)/6.0);
    if (p < 1e-14) return q;
    double det = a*(b*c - m[4]*m[4]) - m[1]*(m[1]*c - m[4]*m[2]) + m[2]*(m[1]*m[4] - b*m[2]);
    double r = std::min(1.0, std::max(-1.0, det/(2.0*p*p*p)));
    return q + 2.0*p*std::cos(std::acos(r)/3.0);
  }

  double length(double x, double y, double z) { return std::sqrt(x*x + y*y + z*z); }

  //! Remove the part of (x, y, z) that is perpendicular to the surface. In space the normal is zero.
  void into_surface(const Particle& p, double& x, double& y, double& z)
  {
    double c = x*p.Nx + y*p.Ny + z*p.Nz;
    x -= c*p.Nx;  y -= c*p.Ny;  z -= c*p.Nz;
  }

  //! Shortest way between the lines of two rods. (x, y, z) goes from centre to centre before, and from line to line after.
  void between_rods(const Particle& p, const Particle& q, double& x, double& y, double& z)
  {
    const double a = 0.5*p.get_length(), b = 0.5*q.get_length();
    const double c = p.nx*q.nx + p.ny*q.ny + p.nz*q.nz, u = x*p.nx + y*p.ny + z*p.nz, v = x*q.nx + y*q.ny + z*q.nz;
    auto within = [](double s, double limit) { return std::min(limit, std::max(-limit, s)); };
    // The squared distance is convex in the places s and t on the two lines: first without the ends, then one after the other.
    const double det = 1.0 - c*c;
    double s = det > 1e-12 ? within((u - c*v)/det, a) : 0.0;
    const double t = within(c*s - v, b);
    s = within(c*t + u, a);
    x += t*q.nx - s*p.nx;  y += t*q.ny - s*p.ny;  z += t*q.nz - s*p.nz;
  }
}

Engine::Engine() : m_msg(std::make_shared<Messenger>())
{
  std::cout.setstate(std::ios_base::failbit);     // the minimiser of SAMoS prints a line in every step
}

void Engine::create(const std::string& json)
{
  MessengerPtr msg = std::make_shared<Messenger>();
  SystemPtr system = std::make_shared<System>(samos::parse_configuration(json, "configuration"), msg);
  if (system->size() == 0) throw std::runtime_error("There are no particles.");
  m_msg = msg;
  m_system = system;
  m_simulation.reset();  m_integrators.reset();  m_potential.reset();  m_aligner.reset();  m_nlist.reset();  m_constraints.reset();
  m_message.clear();
  m_moving = -1;
  m_vicsek = false;
  m_stride = 0.0;
  m_elapsed = 0.0;
  this->reset_clock();
}

void Engine::setup(const std::vector<Call>& calls, double dt)
{
  if (!m_system) throw std::runtime_error("There is no system yet.");
  m_msg->errors.clear();
  m_msg->warnings.clear();
  NeighbourListPtr nlist;
  auto constraints = std::make_shared<Constrainer>(m_system, m_msg);
  auto potential = std::make_shared<Potential>(m_system, m_msg);
  auto aligner = std::make_shared<Aligner>(m_system, m_msg);
  IntegratorManagerPtr integrators;
  std::vector<ConstraintPtr> surfaces;
  int dimensions = 2, moving = -1;
  bool inertia = false, vicsek = false;
  double stride = 0.0;
  Registry& make = registry();
  const double old_dt = m_system->get_integrator_step();
  try
  {
    m_system->set_integrator_step(dt);
    for (const Call& call : calls)
    {
      const std::string& object = call.object, & name = call.name;
      pairs_type params = call.params;
      if (object == "nlist")
      {
        double rcut = lexical_cast<double>(params.at("rcut")), pad = lexical_cast<double>(params.at("pad"));
        params.erase("rcut");
        params.erase("pad");
        nlist = std::make_shared<NeighbourList>(m_system, m_msg, rcut, pad, params);
        continue;
      }
      if (!nlist) throw std::runtime_error("The neighbour list has to come first.");
      if (object == "constraint")
      {
        ConstraintPtr c = make.make_constraint(name, m_system, params);
        constraints->add_constraint(name, c);
        if (name == "none" || name == "slab") dimensions = 3;
        else surfaces.push_back(c);
      }
      else if (object == "group")
      {
        // SAMoS would add the same particles once more, and they would then move twice in each step.
        if (!m_system->has_group(name)) m_system->make_group(name, params);
        const std::vector<int> members = m_system->get_group(name)->get_particles();
        moving = members.size();
        for (int i = 0; i < moving; i++) if (members[i] != i) throw std::runtime_error("The particles that move have to come first.");
        if (moving == 0) throw std::runtime_error("There are no particles that move.");
      }
      else if (object == "pair") potential->add_pair_potential(name, make.make_pair_potential(name, m_system, nlist, params));
      else if (object == "pair_params") potential->add_pair_potential_parameters(name, params);
      else if (object == "bond") potential->add_bond_potential(name, make.make_bond_potential(name, m_system, params));
      else if (object == "angle") potential->add_angle_potential(name, make.make_angle_potential(name, m_system, params));
      else if (object == "external") potential->add_external_potential(name, make.make_external_potential(name, m_system, params));
      else if (object == "external_params") potential->add_external_potential_parameters(name, params);
      else if (object == "pair_align") aligner->add_pair_align(name, make.make_pair_aligner(name, m_system, nlist, params));
      else if (object == "pair_align_params") aligner->add_pair_align_parameters(name, params);
      else if (object == "external_align") aligner->add_external_align(name, make.make_external_aligner(name, m_system, params));
      else if (object == "integrator")
      {
        if (!integrators) integrators = std::make_shared<IntegratorManager>(m_system, constraints, potential, aligner, nlist);
        integrators->add(name, params);
        inertia = inertia || name == "langevin" || name == "fire";
        if (name == "vicsek")
        {
          vicsek = true;
          stride = std::fabs(lexical_cast<double>(params.at("v0")))*dt;
        }
      }
      else throw std::runtime_error("Unknown object \"" + object + "\".");
    }
    if (!integrators) throw std::runtime_error("There is no integrator.");
  }
  catch (...)
  {
    m_system->set_integrator_step(old_dt);
    throw;
  }
  int step = m_simulation ? m_simulation->get_time_step() : 0;
  m_nlist = nlist;  m_constraints = constraints;  m_potential = potential;  m_aligner = aligner;  m_integrators = integrators;
  m_surfaces = surfaces;
  m_dt = dt;  m_dimensions = dimensions;  m_inertia = inertia;  m_moving = moving;
  m_simulation = std::make_shared<Simulation>(m_system, m_integrators, m_constraints, m_potential, m_aligner, m_nlist);
  m_simulation->set_time_step(step);
  // Vicsek particles follow their velocity. When the model is new to them, they set off along their directors.
  if (vicsek)
    for (int i = 0; i < this->moving(); i++)
    {
      Particle& p = m_system->get_particle(i);
      if (m_vicsek && length(p.vx, p.vy, p.vz) > 0.0) continue;
      p.vx = stride/dt*p.nx;  p.vy = stride/dt*p.ny;  p.vz = stride/dt*p.nz;
    }
  m_vicsek = vicsek;
  m_stride = stride;
  for (int i = 0; i < m_system->size(); i++) m_constraints->enforce(m_system->get_particle(i));
  // Computing forces also draws the reversals of nematic particles, once for each time step, starting from step 0.
  // They belong to the run, so forces are computed for the step before.
  const int now = m_system->get_step();
  m_system->set_step(-1);
  this->update();
  m_system->set_step(now);
  if (m_vicsek) this->point_along_velocities();
}

void Engine::point_along_velocities()
{
  for (int i = 0; i < this->moving(); i++)
  {
    Particle& p = m_system->get_particle(i);
    const double v = length(p.vx, p.vy, p.vz);
    if (v > 0.0) { p.nx = p.vx/v;  p.ny = p.vy/v;  p.nz = p.vz/v; }
  }
}

void Engine::update()
{
  m_system->reset_forces();
  m_system->reset_torques();
  m_potential->compute(m_dt);
  m_aligner->compute();
}

int Engine::run(int n)
{
  m_message.clear();
  if (!m_simulation) throw std::runtime_error("The model has not been set up.");
  if (n < 1) return 0;
  State before = this->save();
  m_before = this->unwrapped_exact();
  std::string reason;
  try
  {
    m_simulation->run(n - 1, false);              // Simulation::run(k) makes k + 1 steps
    this->update();                               // so that forces and energies belong to the positions
    if (m_vicsek) this->point_along_velocities();
    m_elapsed = n*m_dt;
    if (this->sound(reason))
    {
      m_time += n*m_dt;
      m_steps += n;
      return n;
    }
  }
  catch (std::exception& e) { reason = e.what(); }
  m_message = reason;
  this->restore(before);
  m_nlist->build();
  this->update();
  m_elapsed = 0.0;
  return 0;
}

bool Engine::sound(std::string& reason) const
{
  double lx = 0.0, ly = 0.0, lz = 0.0, shift = 0.0, radius = 0.0;
  this->box(lx, ly, lz);
  const int N = m_system->size();
  const std::vector<double> now = this->unwrapped_exact();
  bool lost = false;
  for (int i = 0; i < N; i++)
  {
    Particle& p = m_system->get_particle(i);
    if (!std::isfinite(p.x + p.y + p.z + p.vx + p.vy + p.vz + p.nx + p.ny + p.nz + p.fx + p.fy + p.fz)) lost = true;
    if (std::fabs(p.x) > 0.5001*lx || std::fabs(p.y) > 0.5001*ly || std::fabs(p.z) > 0.5001*lz) lost = true;
    shift = std::max(shift, length(now[3*i] - m_before[3*i], now[3*i+1] - m_before[3*i+1], now[3*i+2] - m_before[3*i+2]));
    radius += p.get_radius()/N;
    for (const ConstraintPtr& c : m_surfaces)
    {
      double gx = 0.0, gy = 0.0, gz = 0.0;
      c->compute_gradient(p, gx, gy, gz);
      double g = length(gx, gy, gz);
      if (g > 0.0 && std::fabs(c->constraint_value(p)) > 0.05*p.get_radius()*g) lost = true;
    }
    if (lost) break;
  }
  if (lost || shift*m_dt/m_elapsed > radius + 1.0001*m_stride)          // without forces a Vicsek particle can go as far as it likes
  {
    reason = "The time step is too long: particles moved too far in one step.";
    return false;
  }
  if (this->moving() == N) return true;
  double wall = 0.0;
  for (int i = this->moving(); i < N; i++) wall = std::max(wall, length(now[3*i], now[3*i+1], now[3*i+2]));
  for (int i = 0; i < this->moving(); i++)
    if (length(now[3*i], now[3*i+1], now[3*i+2]) > wall)
    {
      reason = "Particles were pushed through the wall. Make them stiffer, or let them push less.";
      return false;
    }
  return true;
}

// ---------------------------------------------------------------------------------------------- state

Engine::State Engine::save() const
{
  State s;
  for (int i = 0; i < m_system->size(); i++)
  {
    const Particle& p = m_system->get_particle(i);
    for (double x : {p.x, p.y, p.z}) s.r.push_back(x);
    for (double x : {p.vx, p.vy, p.vz}) s.v.push_back(x);
    for (double x : {p.nx, p.ny, p.nz}) s.n.push_back(x);
    for (int x : {p.ix, p.iy, p.iz}) s.image.push_back(x);
    s.q.push_back(p.q);
    s.omega.push_back(p.omega);
  }
  return s;
}

void Engine::restore(const State& s)
{
  for (int i = 0; i < m_system->size(); i++)
  {
    Particle& p = m_system->get_particle(i);
    const double* r = &s.r[3*i], * v = &s.v[3*i], * n = &s.n[3*i];
    p.x = r[0];  p.y = r[1];  p.z = r[2];
    p.vx = v[0];  p.vy = v[1];  p.vz = v[2];
    p.nx = n[0];  p.ny = n[1];  p.nz = n[2];
    p.ix = s.image[3*i];  p.iy = s.image[3*i+1];  p.iz = s.image[3*i+2];
    p.q = s.q[i];
    p.omega = s.omega[i];
  }
}

void Engine::box(double& lx, double& ly, double& lz) const
{
  BoxPtr b = m_system->get_box();
  lx = b->Lx;  ly = b->Ly;  lz = b->Lz;
}

std::string Engine::configuration(const std::string& metadata) const { return samos::configuration_json(*m_system, metadata); }

std::vector<double> Engine::unwrapped_exact() const
{
  double lx, ly, lz;
  this->box(lx, ly, lz);
  std::vector<double> out;
  out.reserve(3*m_system->size());
  for (int i = 0; i < m_system->size(); i++)
  {
    const Particle& p = m_system->get_particle(i);
    out.push_back(p.x + p.ix*lx);  out.push_back(p.y + p.iy*ly);  out.push_back(p.z + p.iz*lz);
  }
  return out;
}

std::vector<double> Engine::mean_velocities() const
{
  std::vector<double> out(3*m_system->size(), 0.0);
  const bool known = m_elapsed > 0.0 && m_before.size() == out.size();
  const std::vector<double> now = this->unwrapped_exact();
  for (int i = 0; i < m_system->size(); i++)
  {
    const Particle& p = m_system->get_particle(i);
    if (m_inertia)
    {
      double x = p.vx, y = p.vy, z = p.vz;
      into_surface(p, x, y, z);          // the last half step of the integrator can leave a part normal to the surface
      out[3*i] = x;  out[3*i+1] = y;  out[3*i+2] = z;
    }
    else if (known) for (int k = 3*i; k < 3*i + 3; k++) out[k] = (now[k] - m_before[k])/m_elapsed;
  }
  return out;
}

#define ROWS(function, type, ...)                                                    \
  void Engine::function(std::vector<type>& out) const                                \
  {                                                                                  \
    out.clear();                                                                     \
    for (int i = 0; i < this->moving(); i++)                                         \
    {                                                                                \
      const Particle& p = m_system->get_particle(i);                                 \
      for (auto x : {__VA_ARGS__}) out.push_back(static_cast<type>(x));              \
    }                                                                                \
  }
ROWS(positions, float, p.x, p.y, p.z)
ROWS(directors, float, p.nx, p.ny, p.nz)
ROWS(normals, float, p.Nx, p.Ny, p.Nz)
ROWS(radii, float, p.get_radius())
ROWS(types, int, p.get_type())
ROWS(molecules, int, p.molecule)
#undef ROWS

void Engine::unwrapped(std::vector<float>& out) const
{
  std::vector<double> r = this->unwrapped_exact();
  out.assign(r.begin(), r.begin() + 3*this->moving());
}

void Engine::velocities(std::vector<float>& out) const
{
  std::vector<double> v = this->mean_velocities();
  out.assign(v.begin(), v.begin() + 3*this->moving());
}

void Engine::bonds(std::vector<int>& out) const
{
  out.clear();
  for (int i = 0; i < m_system->num_bonds(); i++)
  {
    const Bond& b = m_system->get_bond(i);
    out.push_back(b.i);  out.push_back(b.j);
  }
}

// ---------------------------------------------------------------------------------------- measurements

template <typename F> void Engine::each_pair(double reach, F f) const
{
  const int N = m_system->size();
  double L[3], largest = 0.0, longest = 0.0;
  this->box(L[0], L[1], L[2]);
  const bool wrap = m_system->get_periodic();
  for (int i = 0; i < N; i++)
  {
    largest = std::max(largest, m_system->get_particle(i).get_radius());
    if (m_rods) longest = std::max(longest, m_system->get_particle(i).get_length());
  }
  const double cut = 2.0*reach*largest + longest;
  int n[3];
  for (int k = 0; k < 3; k++) n[k] = std::max(1, std::min(128, static_cast<int>(L[k]/cut)));
  auto cell = [&](const Particle& p)
  {
    double x[3] = {p.x, p.y, p.z};
    int c[3];
    for (int k = 0; k < 3; k++) c[k] = std::min(n[k] - 1, std::max(0, static_cast<int>((x[k]/L[k] + 0.5)*n[k])));
    return std::array<int, 3>{c[0], c[1], c[2]};
  };
  std::vector<int> first(n[0]*n[1]*n[2], -1), next(N, -1);
  for (int i = N - 1; i >= 0; i--)
  {
    auto c = cell(m_system->get_particle(i));
    int& head = first[(c[0]*n[1] + c[1])*n[2] + c[2]];
    next[i] = head;
    head = i;
  }
  //! Cells next to c along one side, each of them once
  auto around = [&](int c, int k, int out[3])
  {
    int count = 0;
    for (int d = -1; d <= 1; d++)
    {
      int at = c + d;
      if (at < 0 || at >= n[k])
      {
        if (!wrap) continue;
        at = (at + n[k]) % n[k];
      }
      if (std::find(out, out + count, at) == out + count) out[count++] = at;
    }
    return count;
  };
  for (int i = 0; i < N; i++)
  {
    const Particle& p = m_system->get_particle(i);
    auto c = cell(p);
    int a[3][3], count[3];
    for (int k = 0; k < 3; k++) count[k] = around(c[k], k, a[k]);
    for (int x = 0; x < count[0]; x++) for (int y = 0; y < count[1]; y++) for (int z = 0; z < count[2]; z++)
      for (int j = first[(a[0][x]*n[1] + a[1][y])*n[2] + a[2][z]]; j >= 0; j = next[j])
      {
        if (j <= i) continue;
        const Particle& o = m_system->get_particle(j);
        double dx = o.x - p.x, dy = o.y - p.y, dz = o.z - p.z;
        m_system->apply_periodic(dx, dy, dz);
        const double far = reach*(p.get_radius() + o.get_radius());
        double r = length(dx, dy, dz);
        if (m_rods && r < far + 0.5*(p.get_length() + o.get_length()))
        {
          between_rods(p, o, dx, dy, dz);
          r = length(dx, dy, dz);
        }
        if (r < far) f(i, j, dx, dy, dz, r);
      }
  }
}

std::vector<int> Engine::clusters(std::vector<int>& sizes) const
{
  const int N = this->moving();
  std::vector<int> parent(N);
  std::iota(parent.begin(), parent.end(), 0);
  auto root = [&](int i) { while (parent[i] != i) i = parent[i] = parent[parent[i]]; return i; };
  this->each_pair(m_touching, [&](int i, int j, double, double, double, double) { if (j < N) parent[root(i)] = root(j); });
  sizes.assign(N, 0);
  for (int i = 0; i < N; i++) sizes[parent[i] = root(i)]++;
  return parent;
}

std::vector<Engine::Pair> Engine::neighbours() const
{
  std::vector<Pair> pairs;
  if (m_dimensions == 3 || m_rods)
  {
    this->each_pair(NEAR, [&](int i, int j, double x, double y, double z, double) { if (j < this->moving()) pairs.push_back({i, j, x, y, z}); });
    return pairs;
  }
  // Everybody who could lie in a circle through i and j is closer than `far` to one of them
  struct Other { int j;  double x, y, z, r; };
  const int N = m_system->size();
  std::vector<std::vector<Other>> around(N);
  const double far = std::hypot(0.5*REACH, AWAY + std::hypot(0.5*REACH, AWAY));
  this->each_pair(far, [&](int i, int j, double x, double y, double z, double r)
  {
    around[i].push_back({j, x, y, z, r});  around[j].push_back({i, -x, -y, -z, r});
  });
  // The nearest ones are the most likely to lie in between
  for (auto& list : around) std::sort(list.begin(), list.end(), [](const Other& a, const Other& b) { return a.r < b.r; });
  // The wall is no neighbour, but it can lie between two particles.
  for (int i = 0; i < this->moving(); i++)
  {
    const Particle& p = m_system->get_particle(i);
    for (const Other& o : around[i])
    {
      const Particle& q = m_system->get_particle(o.j);
      const double size = p.get_radius() + q.get_radius();
      if (o.j <= i || o.j >= this->moving() || o.r >= REACH*size || o.r == 0.0) continue;
      // The centres of all circles through both are on the line that starts in the middle between them and is normal to d
      const double d[3] = {o.x/o.r, o.y/o.r, o.z/o.r}, n[3] = {p.Nx + q.Nx, p.Ny + q.Ny, p.Nz + q.Nz};
      double t[3] = {n[1]*d[2] - n[2]*d[1], n[2]*d[0] - n[0]*d[2], n[0]*d[1] - n[1]*d[0]};
      const double l = length(t[0], t[1], t[2]);
      if (l == 0.0) continue;
      double low = -AWAY*size, high = AWAY*size;
      // k is outside of the circle around the centre s if u^2 + v^2 - 2 s v > (r/2)^2, where u and v are its distances from
      // the middle along d and t. Heights above the surface are left out, but the distance from the middle stays what it is.
      auto limit = [&](double x, double y, double z)
      {
        const double power = x*x + y*y + z*z - 0.25*o.r*o.r, u = x*d[0] + y*d[1] + z*d[2];
        double v = (x*t[0] + y*t[1] + z*t[2])/l;
        const double all = power + 0.25*o.r*o.r, flat = u*u + v*v;
        if (all > 1.000001*flat && flat > 0.0) v *= std::sqrt(all/flat);
        if (v > 0.0) high = std::min(high, 0.5*power/v);
        else if (v < 0.0) low = std::max(low, 0.5*power/v);
        else if (power < 0.0) high = low;
        return low < high;
      };
      const double mx = 0.5*o.x, my = 0.5*o.y, mz = 0.5*o.z;
      bool open = true;
      for (const Other& k : around[i]) if (k.j != o.j && !(open = limit(k.x - mx, k.y - my, k.z - mz))) break;
      if (!open) continue;
      for (const Other& k : around[o.j]) if (k.j != i && !(open = limit(k.x + mx, k.y + my, k.z + mz))) break;
      if (!open) continue;
      if (high - low > 1e-9*size) pairs.push_back({i, o.j, o.x, o.y, o.z});
    }
  }
  return pairs;
}

std::vector<float> Engine::values(const std::string& name) const
{
  const int N = this->moving();
  std::vector<float> out(N, 0.0f);
  if (name == "speed")
  {
    std::vector<double> v = this->mean_velocities();
    for (int i = 0; i < N; i++) out[i] = length(v[3*i], v[3*i+1], v[3*i+2]);
  }
  else if (name == "force")
  {
    for (int i = 0; i < N; i++)
    {
      const Particle& p = m_system->get_particle(i);
      double x = p.fx, y = p.fy, z = p.fz;
      into_surface(p, x, y, z);
      out[i] = length(x, y, z);
    }
  }
  else if (name == "neighbours")
    for (const Pair& e : this->neighbours()) { out[e.i]++;  out[e.j]++; }
  else if (name == "cluster")
  {
    std::vector<int> sizes, at = this->clusters(sizes);
    for (int i = 0; i < N; i++) out[i] = sizes[at[i]];
  }
  else if (name == "order" || name == "nematic")
  {
    std::vector<int> count(N, 0);
    const bool axes = name == "nematic";
    const double d = m_dimensions;
    for (const auto& [i, j, x, y, z] : this->neighbours())
    {
      const Particle& p = m_system->get_particle(i), & o = m_system->get_particle(j);
      double c = p.nx*o.nx + p.ny*o.ny + p.nz*o.nz;
      if (axes) c = (d*c*c - 1.0)/(d - 1.0);
      out[i] += c;  out[j] += c;
      count[i]++;  count[j]++;
    }
    for (int i = 0; i < N; i++) out[i] = count[i] ? out[i]/count[i] : NAN;
  }
  else if (name == "hexatic")
  {
    std::vector<double> re(N, 0.0), im(N, 0.0);
    std::vector<int> count(N, 0);
    // Angle around the normal, measured from any direction in the tangent plane that is the same for all neighbours
    auto add = [&](int i, double x, double y, double z)
    {
      const Particle& p = m_system->get_particle(i);
      double ex = p.Ny, ey = -p.Nx, ez = 0.0;
      if (std::fabs(p.Nz) > 0.9) { ex = 0.0;  ey = p.Nz;  ez = -p.Ny; }
      double fx = p.Ny*ez - p.Nz*ey, fy = p.Nz*ex - p.Nx*ez, fz = p.Nx*ey - p.Ny*ex;
      double angle = 6.0*std::atan2(x*fx + y*fy + z*fz, x*ex + y*ey + z*ez);
      re[i] += std::cos(angle);  im[i] += std::sin(angle);
      count[i]++;
    };
    for (const auto& [i, j, x, y, z] : this->neighbours()) { add(i, x, y, z);  add(j, -x, -y, -z); }
    for (int i = 0; i < N; i++) out[i] = count[i] ? std::hypot(re[i], im[i])/count[i] : 0.0;
  }
  else throw std::runtime_error("Unknown quantity \"" + name + "\".");
  return out;
}

Engine::Status Engine::status() const
{
  Status s;
  const int N = this->moving();
  s.energy = m_potential->compute_potential_energy();
  double n[3] = {0, 0, 0}, l[3] = {0, 0, 0}, q[6] = {0, 0, 0, 0, 0, 0}, squares = 0.0;
  bool flat = m_dimensions == 2;
  for (int i = 0; i < N; i++)
  {
    const Particle& p = m_system->get_particle(i);
    if (p.Nz != 1.0) flat = false;
    double vx = p.vx, vy = p.vy, vz = p.vz;
    into_surface(p, vx, vy, vz);
    s.temperature += p.mass*(vx*vx + vy*vy + vz*vz)/(N*m_dimensions);
    n[0] += p.nx/N;  n[1] += p.ny/N;  n[2] += p.nz/N;
    double r = length(p.x, p.y, p.z);
    if (r > 0.0)
    {
      l[0] += (p.y*p.nz - p.z*p.ny)/(N*r);  l[1] += (p.z*p.nx - p.x*p.nz)/(N*r);  l[2] += (p.x*p.ny - p.y*p.nx)/(N*r);
    }
    q[0] += p.nx*p.nx/N;  q[1] += p.nx*p.ny/N;  q[2] += p.nx*p.nz/N;  q[3] += p.ny*p.ny/N;  q[4] += p.ny*p.nz/N;  q[5] += p.nz*p.nz/N;
    double x = p.fx, y = p.fy, z = p.fz;
    into_surface(p, x, y, z);
    double f = length(x, y, z);
    s.max_force = std::max(s.max_force, f);
    squares += f*f/N;
  }
  s.mean_force = std::sqrt(squares);
  s.polar = length(n[0], n[1], n[2]);
  s.rotation = length(l[0], l[1], l[2]);
  double d = flat ? 2.0 : 3.0;
  s.nematic = (d*largest_eigenvalue(q) - 1.0)/(d - 1.0);
  std::vector<int> sizes;
  this->clusters(sizes);
  s.largest_cluster = static_cast<double>(*std::max_element(sizes.begin(), sizes.end()))/N;
  s.closest = 1.5;
  this->each_pair(1.5, [&](int i, int j, double, double, double, double r)
    { if (i < N) s.closest = std::min(s.closest, r/(m_system->get_particle(i).get_radius() + m_system->get_particle(j).get_radius())); });
  return s;
}

std::vector<float> Engine::pair_distribution(double r_max, int bins, int samples) const
{
  const int N = this->moving(), step = std::max(1, N/samples);
  double lx, ly, lz;
  this->box(lx, ly, lz);
  std::vector<double> count(bins, 0.0);
  int used = 0;
  for (int i = 0; i < N; i += step, used++)
  {
    const Particle& p = m_system->get_particle(i);
    for (int j = 0; j < N; j++)
    {
      if (i == j) continue;
      const Particle& o = m_system->get_particle(j);
      double dx = o.x - p.x, dy = o.y - p.y, dz = o.z - p.z;
      m_system->apply_periodic(dx, dy, dz);
      double r = length(dx, dy, dz);
      if (r < r_max) count[static_cast<int>(r/r_max*bins)]++;
    }
  }
  std::vector<float> out(bins);
  const double density = m_dimensions == 2 ? (N - 1)/(lx*ly) : (N - 1)/(lx*ly*lz);
  for (int b = 0; b < bins; b++)
  {
    double a = b*r_max/bins, c = (b + 1)*r_max/bins;
    double shell = m_dimensions == 2 ? PI*(c*c - a*a) : 4.0/3.0*PI*(c*c*c - a*a*a);
    out[b] = count[b]/(used*density*shell);
  }
  return out;
}
