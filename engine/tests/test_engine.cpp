/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE).
 *
 * Tests of what WebSAMoS adds to SAMoS: the random numbers, setting up a model, undoing failed steps, and measuring.
 * The physics is tested in tests/, through the same calls that the page makes. */

#include <cmath>
#include <cstdio>
#include <functional>
#include <sstream>
#include <stdexcept>

#include "engine.hpp"
#include "rng.hpp"

namespace
{
  int failed = 0, checks = 0;

  void check(bool ok, const std::string& what)
  {
    checks++;
    if (!ok) { failed++;  std::fprintf(stderr, "    FAILED: %s\n", what.c_str()); }
  }

  void close(double a, double b, double tolerance, const std::string& what)
  {
    char text[300];
    std::snprintf(text, sizeof text, "%s: %.12g instead of %.12g", what.c_str(), a, b);
    check(std::fabs(a - b) <= tolerance, text);
  }

  void test(const char* name, const std::function<void()>& body)
  {
    int before = failed;
    try { body(); }
    catch (std::exception& e) { check(false, std::string("exception: ") + e.what()); }
    std::printf("%s  %s\n", failed == before ? "ok    " : "FAILED", name);
  }

  std::string throws(const std::function<void()>& body)
  {
    try { body(); }
    catch (std::exception& e) { return e.what(); }
    return "";
  }

  struct P { double x, y, z, nx, ny, nz; int type = 1; double radius = 1.0; double length = 1.0; };

  std::string configuration(double lx, double ly, double lz, bool periodic, const std::vector<P>& particles)
  {
    std::ostringstream s;
    s.precision(17);
    s << "{\"format\":\"samos\",\"schema_version\":1,\"box\":{\"lengths\":[" << lx << "," << ly << "," << lz << "],\"periodic\":"
      << (periodic ? "true" : "false") << "},\"particles\":[";
    for (size_t i = 0; i < particles.size(); i++)
    {
      const P& p = particles[i];
      s << (i ? "," : "") << "{\"id\":" << i << ",\"r\":[" << p.x << "," << p.y << "," << p.z << "],\"n\":[" << p.nx << "," << p.ny << ","
        << p.nz << "],\"type\":" << p.type << ",\"radius\":" << p.radius << ",\"length\":" << p.length << "}";
    }
    s << "]}";
    return s.str();
  }

  std::vector<Call> model(const std::string& constraint, pairs_type surface, std::vector<Call> more, double rcut = 2.0)
  {
    std::vector<Call> calls = {{"nlist", "", {{"rcut", std::to_string(rcut)}, {"pad", "0.5"}}}, {"constraint", constraint, surface}};
    calls.insert(calls.end(), more.begin(), more.end());
    return calls;
  }

  const Call SOFT{"pair", "soft", {{"k", "10"}, {"use_particle_radii", "true"}}};
  const Call STILL{"integrator", "brownian_pos", {{"mu", "1"}, {"temperature", "0"}, {"rng", "none"}}};
}

int main()
{
  test("Random numbers are those of GSL", []
  {
    struct { int seed; double first, uniform, gauss, sum; } gsl[] = {
      {0, 0.999741748906672, 0.86794692417606711, -1.2425026882489505, -32.196317347401575},
      {1, 0.41702199843712151, 0.32580996979959309, 0.99328180123113585, 201.10120415976624},
      {12345, 0.92961608665063977, 0.79764453810639679, 1.347087356082278, -60.986419760188305},
      {-7, 0.055677100084722042, 0.68278035800904036, -0.58975501946632491, 182.24521880858427}};
    for (auto& g : gsl)
    {
      RNG rng(g.seed);
      close(rng.drnd(), g.first, 0.0, "first uniform number");
      double u = 0.0, sum = 0.0;
      for (int i = 0; i < 2000; i++) u = rng.drnd();
      close(u, g.uniform, 0.0, "uniform number 2001");
      close(rng.gauss_rng(1.0), g.gauss, 1e-15, "normal number");
      for (int i = 0; i < 3000; i++) sum += rng.gauss_rng(2.0);
      close(sum, g.sum, 1e-10, "sum of 3000 normal numbers");
    }
  });

  test("Two overlapping discs: energy, force and relaxation", []
  {
    Engine e;
    e.create(configuration(20, 20, 10, true, {{-9.6, 0, 0, 1, 0, 0}, {9.4, 0, 0, 0, 1, 0}}));     // 1 apart across the boundary
    e.setup(model("plane", {}, {SOFT, STILL}), 0.001);
    close(e.status().energy, 5.0, 1e-9, "energy k (2a - r)^2 / 2");
    close(e.values("force")[0], 10.0, 1e-6, "force k (2a - r)");
    close(e.status().closest, 0.5, 1e-9, "closest distance");
    check(e.run(1) == 1, "one step");
    close(e.status().closest, 0.51, 1e-9, "distance after one step grows by 2 mu F dt");
    close(e.time(), 0.001, 1e-15, "time");
    check(e.run(10) == 10 && e.steps() == 11, "run makes the number of steps it is asked for");
    double gap = 1.0;
    for (int i = 0; i < 11; i++) gap -= 2*10*gap*0.001;
    close(e.status().closest, (2.0 - gap)/2.0, 1e-9, "distance after eleven steps");
  });

  test("Running in parts gives the same as running at once", []
  {
    std::vector<P> particles;
    for (int i = 0; i < 100; i++) particles.push_back({-9.0 + 2*(i % 10), -9.0 + 2*(i/10), 0, std::cos(i), std::sin(i), 0});
    std::vector<Call> calls = model("plane", {}, {SOFT, {"external", "self_propulsion", {{"alpha", "2"}}},
      {"integrator", "brownian_pos", {{"mu", "1"}, {"seed", "3"}, {"temperature", "0.1"}}},
      {"integrator", "brownian_align", {{"nu", "0.5"}, {"seed", "4"}}}});
    std::vector<float> a, b;
    for (auto* out : {&a, &b})
    {
      Engine e;
      e.create(configuration(20, 20, 10, true, particles));
      e.setup(calls, 0.001);
      if (out == &a) e.run(600);
      else for (int i = 0; i < 60; i++) e.run(10);
      e.unwrapped(*out);
    }
    double worst = 0.0;
    for (size_t i = 0; i < a.size(); i++) worst = std::max(worst, static_cast<double>(std::fabs(a[i] - b[i])));
    close(worst, 0.0, 1e-5, "largest difference of a coordinate");
  });

  test("Steps that fail are undone", []
  {
    Engine e;
    e.create(configuration(20, 20, 10, true, {{0, 0, 0, 1, 0, 0}, {0.1, 0, 0, 0, 1, 0}}));
    e.setup(model("plane", {}, {{"pair", "lj", {{"sigma", "2"}, {"epsilon", "1"}, {"rcut", "5"}}}, STILL}, 5.0), 0.01);
    std::vector<float> before, after;
    e.positions(before);
    check(e.run(5) == 0, "no step is counted");
    check(e.message().find("time step") != std::string::npos, "the reason is given: " + e.message());
    e.positions(after);
    check(before == after, "positions are as before");
    check(e.steps() == 0 && e.time() == 0.0, "the clock is as before");
  });

  test("A model that cannot be set up leaves the old one in place", []
  {
    Engine e;
    e.create(configuration(20, 20, 10, true, {{0, 0, 0, 1, 0, 0}, {1.5, 0, 0, 0, 1, 0}}));
    e.setup(model("plane", {}, {SOFT, STILL}), 0.001);
    check(throws([&] { e.setup(model("plane", {}, {{"pair", "none_such", {}}, STILL}), 0.01); }).find("none_such") != std::string::npos, "unknown name");
    check(!throws([&] { e.setup(model("plane", {}, {{"integrator", "brownian_pos", {{"nonsense", "1"}}}}), 0.01); }).empty(), "unknown parameter");
    check(!throws([&] { e.setup(model("plane", {}, {SOFT}), 0.01); }).empty(), "no integrator");
    check(e.run(1) == 1, "still runs");
    close(e.time(), 0.001, 1e-15, "with the old time step");
  });

  test("Neighbours, order and clusters in a triangular lattice", []
  {
    std::vector<P> particles;
    const double h = std::sqrt(3.0);
    for (int j = 0; j < 12; j++) for (int i = 0; i < 12; i++)
      particles.push_back({-12.0 + 2*i + (j % 2), h*(j - 6), 0, j % 2 ? 1.0 : -1.0, 0, 0});
    Engine e;
    e.create(configuration(24, 12*h, 10, true, particles));
    e.setup(model("plane", {}, {SOFT, STILL}), 0.001);
    for (float n : e.values("neighbours")) close(n, 6.0, 0.0, "neighbours");
    for (float n : e.values("hexatic")) close(n, 1.0, 1e-5, "hexatic order");
    for (float n : e.values("cluster")) close(n, 144.0, 0.0, "cluster");
    for (float n : e.values("order")) close(n, -1.0/3.0, 1e-6, "2 of 6 neighbours are parallel, 4 antiparallel");
    for (float n : e.values("nematic")) close(n, 1.0, 1e-6, "all axes are parallel");
    Engine::Status s = e.status();
    close(s.polar, 0.0, 1e-12, "polar order");
    close(s.nematic, 1.0, 1e-9, "nematic order");
    close(s.largest_cluster, 1.0, 0.0, "largest cluster");
    e.set_touching(0.99);
    close(e.status().largest_cluster, 1.0/144.0, 1e-15, "nobody is closer than the sum of the radii");
    for (float n : e.values("cluster")) close(n, 1.0, 0.0, "clusters of one");
    e.set_touching(1.01);
    close(e.status().largest_cluster, 1.0, 0.0, "all of them are a little further out");
    check(!throws([&] { e.values("nothing"); }).empty(), "unknown quantity");
  });

  test("Neighbours agree with a search over all pairs", []
  {
    RNG rng(5);
    for (double side : {4.5, 6.0, 9.0, 14.0}) for (bool periodic : {true, false})
    {
      std::vector<P> particles;
      for (int i = 0; i < 150; i++)
        particles.push_back({side*(rng.drnd() - 0.5), side*(rng.drnd() - 0.5), side*(rng.drnd() - 0.5), 1, 0, 0, 1, 0.3 + 0.4*rng.drnd()});
      Engine e;
      e.create(configuration(side, side, side, periodic, particles));
      e.setup(model("none", {}, {SOFT, STILL}, 1.4), 0.001);
      std::vector<float> found = e.values("neighbours");
      auto wrap = [&](double d) { return periodic ? d - side*std::round(d/side) : d; };
      int wrong = 0;
      for (int i = 0; i < 150; i++)
      {
        int count = 0;
        for (int j = 0; j < 150; j++)
        {
          const P& a = particles[i], & b = particles[j];
          double x = wrap(a.x - b.x), y = wrap(a.y - b.y), z = wrap(a.z - b.z);
          if (i != j && std::sqrt(x*x + y*y + z*z) < Engine::NEAR*(a.radius + b.radius)) count++;
        }
        if (count != found[i]) wrong++;
      }
      close(wrong, 0, 0, "particles with a wrong number of neighbours, box " + std::to_string(side));
    }
  });

  test("Neighbours in the plane share an edge of the Voronoi diagram", []
  {
    // Compared with a slow search that knows nothing of the engine: is any of many circles through both particles empty?
    RNG rng(7);
    for (double side : {11.0, 13.0, 18.0}) for (bool wrap_ : {true, false})
    {
      const int N = 120;
      std::vector<P> particles;
      for (int i = 0; i < N; i++) particles.push_back({side*(rng.drnd() - 0.5), side*(rng.drnd() - 0.5), 0, 1, 0, 0, 1, 0.4 + 0.2*rng.drnd()});
      Engine e;
      e.create(configuration(side, side, 10, wrap_, particles));
      e.setup(model("plane", {}, {SOFT, STILL}, 1.4), 0.001);
      std::vector<float> found = e.values("neighbours");
      // The engine may have wrapped particles, so distances are compared and not places
      auto wrap = [&](double d) { return wrap_ ? d - side*std::round(d/side) : d; };
      std::vector<int> count(N, 0);
      for (int i = 0; i < N; i++) for (int j = i + 1; j < N; j++)
      {
        const P& a = particles[i], & b = particles[j];
        const double x = wrap(b.x - a.x), y = wrap(b.y - a.y), r = std::hypot(x, y), size = a.radius + b.radius;
        if (r >= Engine::REACH*size) continue;
        bool any = false;
        for (int m = 0; m <= 4000 && !any; m++)
        {
          const double s = Engine::AWAY*size*(m/2000.0 - 1.0), cx = 0.5*x - s*y/r, cy = 0.5*y + s*x/r, R = std::hypot(cx, cy);
          any = true;
          for (int k = 0; k < N && any; k++)
            if (k != i && k != j && std::hypot(wrap(particles[k].x - a.x - cx), wrap(particles[k].y - a.y - cy)) < R) any = false;
        }
        if (any) { count[i]++;  count[j]++; }
      }
      int wrong = 0;
      for (int i = 0; i < N; i++) if (count[i] != found[i]) wrong++;
      check(wrong <= 2, std::to_string(wrong) + " of 120 particles differ from the slow search, box " + std::to_string(side));      // it misses very short edges
    }
  });

  test("Distances between rods agree with SAMoS and with a slow search", []
  {
    RNG rng(11);
    const double k = 10.0;
    double worst = 0.0, slow = 0.0;
    int touching = 0;
    for (int n = 0; n < 3000; n++)
    {
      // Any two rods across the boundary; some of them are parallel, or almost
      const double a = 2*M_PI*rng.drnd(), tilt[] = {0.0, 1e-7, 1e-3, 2*M_PI*rng.drnd(), 2*M_PI*rng.drnd(), M_PI}, b = a + tilt[n % 6];
      P p{9.9, 1.0, 0, std::cos(a), std::sin(a), 0, 1, 0.5, 0.5 + 5*rng.drnd()}, q{-9.9 + 5*rng.drnd(), 1.0 + 5*(rng.drnd() - 0.5), 0, std::cos(b), std::sin(b), 0, 1, 0.3 + 0.4*rng.drnd(), 0.5 + 5*rng.drnd()};
      Engine e;
      e.create(configuration(20, 20, 10, true, {p, q}));
      e.setup(model("plane", {}, {{"pair", "rod", {{"k", "10"}}}, STILL}, 8.0), 0.001);
      e.set_rods(true);
      const double size = p.radius + q.radius, found = e.status().closest*size;
      double least = 1e9;
      const double dx = q.x + 20 - p.x, dy = q.y - p.y;
      for (int i = 0; i <= 200; i++) for (int j = 0; j <= 200; j++)
      {
        const double s = p.length*(i/200.0 - 0.5), t = q.length*(j/200.0 - 0.5);
        least = std::min(least, std::hypot(dx + t*q.nx - s*p.nx, dy + t*q.ny - s*p.ny));
      }
      if (least < 1.4*size) slow = std::max(slow, std::max(found - least, least - found - 0.03));
      const double energy = e.status().energy;
      if (energy == 0.0) { check(found >= size - 1e-9, "rods without energy do not overlap"); continue; }
      touching++;
      worst = std::max(worst, std::fabs(size - std::sqrt(2*energy/k) - found));
    }
    check(touching > 500, std::to_string(touching) + " pairs of rods overlap");
    // SAMoS takes rods with an angle below 1e-5 between them for parallel
    close(worst, 0.0, 1e-6, "largest difference from the distance in the energy of SAMoS");
    close(slow, 0.0, 1e-6, "distances are not longer than those of a search over points on both rods, and not much shorter");
  });

  test("Forces and torques on rods are the slope of the energy", []
  {
    RNG rng(12);
    int compared = 0;
    for (const char* name : {"rod", "ljrod"}) for (int n = 0; n < 400; n++)
    {
      const double a = 2*M_PI*rng.drnd(), b = 2*M_PI*rng.drnd(), h = 1e-6;
      const P p{0, 0, 0, std::cos(a), std::sin(a), 0, 1, 0.5, 3.0}, q{4*(rng.drnd() - 0.5), 4*(rng.drnd() - 0.5), 0, std::cos(b), std::sin(b), 0, 1, 0.5, 2.0};
      const pairs_type params = name[0] == 'r' ? pairs_type{{"k", "10"}} : pairs_type{{"epsilon", "1"}, {"sigma", "1"}, {"WCA", "true"}};
      Engine e;
      e.create(configuration(20, 20, 10, true, {p, q}));
      const std::vector<Call> calls = model("plane", {}, {{"pair", name, params}, STILL, {"integrator", "brownian_align", {{"nu", "0"}, {"mur", "1"}, {"seed", "1"}}}}, 6.0);
      e.setup(calls, 1e-7);
      e.set_rods(true);
      const double near = e.status().closest;
      if (near < 0.7 || near > 0.98) continue;                    // crossed rods are pushed apart along their centres, which is no slope
      auto energy = [&](double x, double y, double turn)
      {
        P o = q;
        o.x += x;  o.y += y;  o.nx = std::cos(b + turn);  o.ny = std::sin(b + turn);
        Engine other;
        other.create(configuration(20, 20, 10, true, {p, o}));
        other.setup(calls, 1e-7);
        return other.status().energy;
      };
      const double fx = -(energy(h, 0, 0) - energy(-h, 0, 0))/(2*h), fy = -(energy(0, h, 0) - energy(0, -h, 0))/(2*h), torque = -(energy(0, 0, h) - energy(0, 0, -h))/(2*h);
      close(e.values("force")[1], std::hypot(fx, fy), 1e-4*(1 + std::hypot(fx, fy)), std::string(name) + ": force");
      check(e.run(1) == 1, "one step");
      const std::string after = e.configuration("{}");                     // it has more digits than directors()
      double nx = 0.0, ny = 0.0;
      check(std::sscanf(after.c_str() + after.rfind("\"n\":[") + 5, "%lf,%lf", &nx, &ny) == 2, "the director can be read");
      close((std::cos(b)*ny - std::sin(b)*nx)/1e-7, torque, 1e-3*(1 + std::fabs(torque)), std::string(name) + ": torque");
      compared++;
    }
    check(compared > 100, std::to_string(compared) + " pairs compared");
  });

  test("Neighbours and clusters of rods", []
  {
    // Two pairs side by side and one alone; the centres of the first pair are far apart, but the rods touch.
    Engine e;
    e.create(configuration(40, 40, 10, true, {{0, 0, 0, 1, 0, 0, 1, 0.5, 4}, {3, 1.02, 0, -1, 0, 0, 1, 0.5, 4}, {0, 10, 0, 1, 0, 0, 1, 0.5, 4}, {0, 11.3, 0, 1, 0, 0, 1, 0.5, 4}, {10, -10, 0, 0, 1, 0, 1, 0.5, 4}}));
    e.setup(model("plane", {}, {{"pair", "rod", {{"k", "10"}}}, STILL}, 6.0), 0.001);
    e.set_rods(true);
    std::vector<float> n = e.values("neighbours"), c = e.values("cluster"), order = e.values("order"), axes = e.values("nematic");
    check(n == std::vector<float>({1, 1, 1, 1, 0}), "neighbours");
    check(c == std::vector<float>({2, 2, 1, 1, 1}), "clusters: 1.02 is close enough, 1.3 is not");
    close(order[0], -1.0, 1e-6, "antiparallel neighbours");
    close(axes[0], 1.0, 1e-6, "with a common axis");
    close(e.status().closest, 1.02, 1e-9, "closest");
  });

  test("A wall of particles that do not move", []
  {
    // Two particles that move and one of the wall, which is of type 2, comes last and overlaps with the second one
    const std::vector<P> particles = {{0, 0, 0, 1, 0, 0, 1, 0.5}, {3, 0, 0, 1, 0, 0, 1, 0.5}, {3.8, 0, 0, -1, 0, 0, 2, 0.5}};
    const Call group{"group", "mobile", {{"not_type", "2"}}}, still{"integrator", "brownian_pos", {{"group", "mobile"}, {"mu", "1"}, {"temperature", "0"}, {"rng", "none"}}};
    Engine e;
    e.create(configuration(20, 20, 10, false, particles));
    check(e.moving() == 3, "without a group everything moves");
    for (int i = 0; i < 3; i++) e.setup(model("plane", {}, {group, SOFT, still}), 0.001);        // again and again, as when settings change
    std::vector<float> r;
    std::vector<int> types;
    e.positions(r);
    e.types(types);
    check(e.size() == 3 && e.moving() == 2 && r.size() == 6 && types.size() == 2 && e.values("force").size() == 2, "arrays are about those that move");
    close(e.status().energy, 0.5*10*0.04, 1e-12, "energy of the contact with the wall");
    close(e.values("force")[1], 2.0, 1e-6, "force from the wall");
    close(e.status().polar, 1.0, 1e-12, "the wall has no direction");
    close(e.status().closest, 0.8, 1e-12, "the wall is a particle that can be too close");
    close(e.status().largest_cluster, 0.5, 1e-12, "the wall belongs to no cluster");
    close(e.values("neighbours")[1], 0.0, 0.0, "the wall is no neighbour");
    check(e.run(1) == 1, "one step");
    e.positions(r);
    close(r[3], 3.0 - 0.002, 1e-6, "one step of motion for each time step");
    check(e.run(5000) == 5000, "many steps");
    const std::string now = e.configuration("{}");
    Engine again;
    again.create(now);
    again.positions(r);
    check(r.size() == 9, "the wall belongs to the configuration");
    close(r[6], 3.8, 1e-6, "the wall has not moved");
    close(r[3], 2.8, 1e-5, "the particle has");

    // Pushed towards the wall harder than it can bear
    const Call push{"external", "self_propulsion", {{"alpha", "30"}}}, one{"external_params", "self_propulsion", {{"type", "1"}, {"alpha", "30"}}}, two{"external_params", "self_propulsion", {{"type", "2"}, {"alpha", "0"}}};
    e.setup(model("plane", {}, {group, SOFT, push, one, two, still}), 0.001);
    const int made = e.run(2000);
    check(made == 0 && e.message().find("wall") != std::string::npos, "a particle that breaks out stops the run: " + e.message());
    e.setup(model("plane", {}, {group, SOFT, still}), 0.001);
    check(e.run(10) == 10, "and it can go on with a weaker force");
    check(throws([&] { e.setup(model("plane", {}, {{"group", "others", {{"type", "2"}}}, SOFT, still}), 0.001); }).find("first") != std::string::npos, "those that move come first");
  });

  test("Steps of the Vicsek model", []
  {
    // Two particles in range of each other, across the boundary, and one that is alone
    const double a = 0.3, b = 1.7, c = 2.5, v0 = 0.8;
    std::vector<P> three = {{9.6, 0, 0, std::cos(a), std::sin(a), 0}, {-9.4, 0.5, 0, std::cos(b), std::sin(b), 0}, {0, 5, 0, std::cos(c), std::sin(c), 0}};
    auto rule = [&](double eta) { return model("plane", {}, {{"pair_align", "vicsek", {{"rcut", "1.5"}}}, {"integrator", "vicsek", {{"seed", "3"}, {"v0", std::to_string(v0)}, {"eta", std::to_string(eta)}, {"mu", "0"}}}}); };
    Engine e;
    e.create(configuration(20, 20, 10, true, three));
    e.setup(rule(0.0), 1.0);
    std::vector<float> r, n, v;
    check(e.run(1) == 1, "a step longer than a radius");
    e.unwrapped(r);  e.directors(n);  e.velocities(v);
    const double both = 0.5*(a + b), angle[3] = {both, both, c};          // two directions of equal weight have their mean in the middle
    for (int i = 0; i < 3; i++)
    {
      close(n[3*i], std::cos(angle[i]), 1e-6, "direction, x");
      close(n[3*i+1], std::sin(angle[i]), 1e-6, "direction, y");
      close(r[3*i] - three[i].x, v0*std::cos(angle[i]), 2e-6, "way of one step, x");
      close(r[3*i+1] - three[i].y, v0*std::sin(angle[i]), 2e-6, "way of one step, y");
      close(std::hypot(v[3*i], v[3*i+1]), v0, 1e-6, "speed");
    }

    // The error of one particle on its own: drawn evenly from -pi eta sqrt(dt) to pi eta sqrt(dt)
    const double eta = 0.4, dt = 0.25, width = M_PI*eta*std::sqrt(dt);
    e.create(configuration(20, 20, 10, true, {{0, 0, 0, 1, 0, 0}}));
    e.setup(rule(eta), dt);
    double before = 0.0, sum = 0.0, squares = 0.0, most = 0.0;
    const int steps = 20000;
    for (int k = 0; k < steps; k++)
    {
      e.run(1);
      e.directors(n);
      const double now = std::atan2(n[1], n[0]), turn = std::remainder(now - before, 2*M_PI);
      before = now;
      sum += turn;  squares += turn*turn;  most = std::max(most, std::fabs(turn));
    }
    check(most < width + 1e-6 && most > 0.999*width, "largest error");
    close(sum/steps, 0.0, 4*width/std::sqrt(3.0*steps), "mean error");
    close(squares/steps, width*width/3, 0.02*width*width/3, "mean square of the error");

    // When the model is new to particles, they start along their directors, whatever their velocity was.
    e.setup(model("plane", {}, {STILL}), 0.01);
    e.run(10);
    e.directors(n);
    e.setup(rule(0.0), 1.0);
    e.unwrapped(r);
    std::vector<float> then;
    check(e.run(1) == 1, "a step after another model");
    e.unwrapped(then);
    close(then[0] - r[0], v0*n[0], 2e-6, "off along the director, x");
    close(then[1] - r[1], v0*n[1], 2e-6, "off along the director, y");
  });

  test("A rounding error does not matter at the rim of the saddle", []
  {
    // A particle that was put back lies on the rim up to the last digit. That digit must not decide if it is reflected.
    const double R = 10, rim = 8;
    auto path = [&](double phi, double heading, double error)
    {
      const double x = rim*(1 + error)*std::cos(phi), y = rim*(1 + error)*std::sin(phi);
      Engine e;
      e.create(configuration(40, 40, 40, false, {{x, y, (x*x - y*y)/(2*R), std::cos(heading), std::sin(heading), 0}}));
      e.setup(model("saddle", {{"R", "10"}, {"rim", "8"}}, {{"pair_align", "vicsek", {{"rcut", "1"}}}, {"integrator", "vicsek", {{"seed", "3"}, {"v0", "0.4"}, {"eta", "0.2"}, {"mu", "0"}}}}), 1.0);
      std::vector<float> r, all;
      int made = 0;
      double farthest = 0;
      for (int k = 0; k < 60; k++)
      {
        made += e.run(1);
        e.unwrapped(r);
        all.insert(all.end(), r.begin(), r.end());
        farthest = std::max(farthest, double(std::hypot(r[0], r[1])));
      }
      check(made == 60 && farthest < rim*(1 + 1e-6), "60 steps inside the rim");
      return all;
    };
    for (double phi : {0.3, 1.1, 2.9, 4.4})
      for (double turn : {-1.0, 0.1, 1.2})
      {
        const std::vector<float> exact = path(phi, phi + turn, 0);
        for (double error : {-1e-15, -3e-16, 3e-16, 1e-15})
        {
          const std::vector<float> other = path(phi, phi + turn, error);
          double most = 0;
          for (size_t i = 0; i < exact.size(); i++) most = std::max(most, std::fabs(double(exact[i]) - other[i]));
          close(most, 0, 1e-5, "largest difference between two paths");
        }
      }
  });

  test("Rotation around the centre and order on a sphere", []
  {
    std::vector<P> ring;
    for (int i = 0; i < 12; i++)
    {
      double a = 2*M_PI*i/12;
      ring.push_back({5*std::cos(a), 5*std::sin(a), 0, -std::sin(a), std::cos(a), 0});
    }
    Engine e;
    e.create(configuration(20, 20, 20, false, ring));
    e.setup(model("sphere", {{"r", "5"}}, {SOFT, STILL}), 0.001);
    Engine::Status s = e.status();
    close(s.rotation, 1.0, 1e-9, "rotation");
    close(s.polar, 0.0, 1e-9, "polar order");
    close(s.nematic, 0.25, 1e-9, "directors spread evenly in a plane: (3/2 - 1)/2");
  });

  test("Pair distribution of random particles is one", []
  {
    RNG rng(8);
    std::vector<P> particles;
    for (int i = 0; i < 3000; i++) particles.push_back({30*(rng.drnd() - 0.5), 30*(rng.drnd() - 0.5), 0, 1, 0, 0, 1, 0.1});
    Engine e;
    e.create(configuration(30, 30, 10, true, particles));
    e.setup(model("plane", {}, {{"pair", "soft", {{"k", "0"}}}, STILL}), 0.001);
    std::vector<float> g = e.pair_distribution(15.0, 15, 3000);
    for (int b = 1; b < 15; b++) close(g[b], 1.0, 0.03, "g(r)");
  });

  std::printf("%d checks, %d failed\n", checks, failed);
  return failed ? 1 : 0;
}
