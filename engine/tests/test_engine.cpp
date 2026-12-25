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

  struct P { double x, y, z, nx, ny, nz; int type = 1; double radius = 1.0; };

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
        << p.nz << "],\"type\":" << p.type << ",\"radius\":" << p.radius << "}";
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
