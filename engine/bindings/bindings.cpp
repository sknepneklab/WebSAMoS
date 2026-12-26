/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE).
 *
 * The JavaScript interface of the engine. Arrays are views of the engine's memory and valid until the next call. */

#include <emscripten/bind.h>
#include <emscripten/val.h>

#include "engine.hpp"

using emscripten::val;

namespace
{
  template <typename T> val view(const std::vector<T>& v) { return val(emscripten::typed_memory_view(v.size(), v.data())); }

  class WebEngine
  {
  public:
    //! These return an empty string, or the reason why they failed.
    std::string create(const std::string& json) { return attempt([&] { m_engine.create(json); }); }

    //! calls: [{ object, name, params }]. A parameter that is true sets a flag; false leaves it out, as in Python.
    std::string setup(val calls, double dt)
    {
      return attempt([&]
      {
        std::vector<Call> list;
        for (const val& c : emscripten::vecFromJSArray<val>(calls))
        {
          Call call{c["object"].as<std::string>(), c["name"].as<std::string>(), {}};
          for (const val& entry : emscripten::vecFromJSArray<val>(val::global("Object").call<val>("entries", c["params"])))
          {
            val value = entry[1];
            if (value.isFalse() || value.isNull() || value.isUndefined()) continue;
            // Numbers become the shortest text that gives the same number back, in JavaScript as in SAMoS.
            call.params[entry[0].as<std::string>()] = value.isTrue() ? "true" : value.call<std::string>("toString");
          }
          list.push_back(call);
        }
        m_engine.setup(list, dt);
      });
    }

    int run(int n) { return m_engine.run(n); }
    void resetClock() { m_engine.reset_clock(); }
    void setTouching(double reach) { m_engine.set_touching(reach); }
    void setRods(bool rods) { m_engine.set_rods(rods); }
    std::string message() const { return m_engine.message(); }
    std::string configuration(const std::string& metadata) const { return m_engine.configuration(metadata); }

    val status() const
    {
      Engine::Status s = m_engine.status();
      double lx, ly, lz;
      m_engine.box(lx, ly, lz);
      val out = val::object(), box = val::array();
      box.set(0, lx);  box.set(1, ly);  box.set(2, lz);
      out.set("box", box);
      out.set("periodic", m_engine.periodic());
      out.set("particles", m_engine.moving());
      out.set("time", m_engine.time());
      out.set("steps", static_cast<double>(m_engine.steps()));
      out.set("dimensions", m_engine.dimensions());
      out.set("energy", s.energy);
      out.set("temperature", s.temperature);
      out.set("polar", s.polar);
      out.set("nematic", s.nematic);
      out.set("rotation", s.rotation);
      out.set("largestCluster", s.largest_cluster);
      out.set("maxForce", s.max_force);
      out.set("meanForce", s.mean_force);
      out.set("closest", s.closest);
      return out;
    }

    val positions() { m_engine.positions(m_floats);  return view(m_floats); }
    val unwrapped() { m_engine.unwrapped(m_floats);  return view(m_floats); }
    val directors() { m_engine.directors(m_floats);  return view(m_floats); }
    val velocities() { m_engine.velocities(m_floats);  return view(m_floats); }
    val normals() { m_engine.normals(m_floats);  return view(m_floats); }
    val radii() { m_engine.radii(m_floats);  return view(m_floats); }
    val types() { m_engine.types(m_ints);  return view(m_ints); }
    val molecules() { m_engine.molecules(m_ints);  return view(m_ints); }
    val bonds() { m_engine.bonds(m_ints);  return view(m_ints); }
    val values(const std::string& name) { m_floats = m_engine.values(name);  return view(m_floats); }
    val pairDistribution(double r_max, int bins, int samples) { m_floats = m_engine.pair_distribution(r_max, bins, samples);  return view(m_floats); }

  private:
    template <typename F> static std::string attempt(F action)
    {
      try { action(); }
      catch (std::exception& e) { std::string what = e.what();  return what.empty() ? "Something went wrong." : what; }
      return "";
    }

    Engine m_engine;
    std::vector<float> m_floats;
    std::vector<int> m_ints;
  };
}

EMSCRIPTEN_BINDINGS(websamos)
{
  emscripten::class_<WebEngine>("Engine")
    .constructor<>()
    .function("create", &WebEngine::create)
    .function("setup", &WebEngine::setup)
    .function("run", &WebEngine::run)
    .function("resetClock", &WebEngine::resetClock)
    .function("setTouching", &WebEngine::setTouching)
    .function("setRods", &WebEngine::setRods)
    .function("message", &WebEngine::message)
    .function("configuration", &WebEngine::configuration)
    .function("status", &WebEngine::status)
    .function("positions", &WebEngine::positions)
    .function("unwrapped", &WebEngine::unwrapped)
    .function("directors", &WebEngine::directors)
    .function("velocities", &WebEngine::velocities)
    .function("normals", &WebEngine::normals)
    .function("radii", &WebEngine::radii)
    .function("types", &WebEngine::types)
    .function("molecules", &WebEngine::molecules)
    .function("bonds", &WebEngine::bonds)
    .function("values", &WebEngine::values)
    .function("pairDistribution", &WebEngine::pairDistribution);
}
