/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE). */

#ifndef WEBSAMOS_ENGINE_HPP
#define WEBSAMOS_ENGINE_HPP

#include <array>
#include <string>
#include <vector>

#include "simulation.hpp"

/*! One call of the SAMoS interface, such as Potential.add_pair("soft", k=10). What is called is given by `object`
 *  (nlist, constraint, group, pair, pair_params, bond, angle, external, external_params, pair_align,
 *  pair_align_params, external_align, integrator) and `name`. The page makes a list of such calls from its settings. The engine carries the list out, and
 *  the exported Python script contains the same calls, so the two cannot describe different models. */
struct Call
{
  std::string object, name;
  pairs_type params;
};

/*! Runs SAMoS for the page: makes the system, sets up the model, makes steps, and measures. */
class Engine
{
public:
  Engine();

  //! Read a configuration in the JSON format of SAMoS. The model has to be set up again after it.
  void create(const std::string& json);
  //! Set up the model. The particles stay as they are. If a call fails, the old model stays.
  void setup(const std::vector<Call>& calls, double dt);
  //! Make up to n steps. Returns the number of steps made. If it is less than n, message() has the reason and the
  //! system is as it was before the call.
  int run(int n);
  //! Compute forces and energies for the present state. Nothing moves.
  void update();
  std::string message() const { return m_message; }

  int size() const { return m_system ? m_system->size() : 0; }
  //! How many particles move. The model can have a group of these, and then the others are a wall. They come last, and
  //! everything that is counted, averaged or given out in arrays is about the first ones only.
  int moving() const { return m_moving < 0 ? this->size() : m_moving; }
  bool periodic() const { return m_system->get_periodic(); }
  double time() const { return m_time; }
  long steps() const { return m_steps; }
  void reset_clock() { m_time = 0.0;  m_steps = 0; }
  void box(double& lx, double& ly, double& lz) const;

  //! The present state in the JSON format of SAMoS
  std::string configuration(const std::string& metadata) const;

  // Arrays with one row per particle that moves
  void positions(std::vector<float>&) const;      //!< x, y, z in the box
  void unwrapped(std::vector<float>&) const;      //!< x, y, z without jumps at the boundary
  void directors(std::vector<float>&) const;
  void velocities(std::vector<float>&) const;     //!< Mean velocity during the last run(); with inertia the velocity
  void normals(std::vector<float>&) const;
  void radii(std::vector<float>&) const;
  void types(std::vector<int>&) const;
  void molecules(std::vector<int>&) const;
  void bonds(std::vector<int>&) const;

  /*! A quantity for every particle: speed, force, neighbours, order (mean polar alignment with neighbours),
   *  nematic (the same for axes), hexatic (|psi_6| in the tangent plane), cluster (size of its cluster). */
  std::vector<float> values(const std::string& name) const;

  struct Status
  {
    double energy = 0.0;           //!< Potential energy
    double temperature = 0.0;      //!< Mean of m v^2 divided by the number of directions a particle can move in
    double polar = 0.0;            //!< |mean director|
    double nematic = 0.0;          //!< Largest eigenvalue of the mean of (d n n - 1)/(d - 1)
    double rotation = 0.0;         //!< |mean of r x n / |r|| around the centre
    double largest_cluster = 0.0;  //!< Fraction of the particles in the largest cluster
    double max_force = 0.0;        //!< Largest force on a particle along the surface
    double mean_force = 0.0;       //!< Root mean square of the same
    double closest = 0.0;          //!< Smallest distance of two particles divided by the sum of their radii (up to 1.5)
  };
  Status status() const;

  //! Pair distribution function from up to `samples` particles; for flat and three-dimensional periodic systems
  std::vector<float> pair_distribution(double r_max, int bins, int samples) const;

  //! Dimensions in which particles move: 2 on a surface, 3 in space
  int dimensions() const { return m_dimensions; }
  //! In space, particles closer than this many mean diameters are neighbours. On a surface it is more exact: two particles
  //! are neighbours if they are closer than REACH and there is an empty circle through both of them, with its centre at most
  //! AWAY from the middle between them. In a dense system these are the pairs of the Delaunay triangulation.
  static constexpr double NEAR = 1.4, REACH = 1.7, AWAY = 0.5;
  //! Particles closer than this many mean diameters belong to one cluster. What is right depends on the forces between them.
  void set_touching(double reach) { m_touching = reach; }
  //! Particles are rods: discs of their radius, moved along a line of their length. Distances are then those of the lines.
  //! SAMoS gives every particle a length, so it cannot be seen from the particles. Neighbours are closer than NEAR.
  void set_rods(bool rods) { m_rods = rods; }

private:
  struct State { std::vector<double> r, v, n;  std::vector<samos::Quaternion> q;  std::vector<int> image;  std::vector<double> omega; };

  int m_moving = -1;                 //!< -1: all of them
  double m_touching = 1.15;
  bool m_rods = false;
  MessengerPtr m_msg;
  SystemPtr m_system;
  NeighbourListPtr m_nlist;
  ConstrainerPtr m_constraints;
  std::vector<ConstraintPtr> m_surfaces;       //!< The constraints that are surfaces, to check that particles are on them
  PotentialPtr m_potential;
  AlignerPtr m_aligner;
  IntegratorManagerPtr m_integrators;
  SimulationPtr m_simulation;
  double m_dt = 0.0, m_time = 0.0;
  long m_steps = 0;
  int m_dimensions = 2;
  bool m_inertia = false;
  bool m_vicsek = false;             //!< Particles go where their velocity points, and their director only shows it
  double m_stride = 0.0;             //!< How far a Vicsek particle goes in one step by itself
  std::vector<double> m_before;      //!< Unwrapped positions before the last run
  double m_elapsed = 0.0;            //!< Time that the last run took
  std::string m_message;

  State save() const;
  void restore(const State&);
  //! In the Vicsek model of SAMoS the velocity is the direction and the director is not used. Let it show the velocity.
  void point_along_velocities();
  std::vector<double> unwrapped_exact() const;
  bool sound(std::string& reason) const;
  std::vector<double> mean_velocities() const;
  //! Call f(i, j, dx, dy, dz, distance) for each pair closer than `reach` times the sum of the radii. For rods this is
  //! the shortest way from one line to the other.
  template <typename F> void each_pair(double reach, F f) const;
  struct Pair { int i, j;  double x, y, z; };
  std::vector<Pair> neighbours() const;
  std::vector<int> clusters(std::vector<int>& sizes) const;
};

#endif
