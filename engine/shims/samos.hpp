/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE).
 *
 * Replaces the header of SAMoS that includes everything. Only what the engine uses is listed here. */

#ifndef __SAMOS_H__
#define __SAMOS_H__

#include "defaults.hpp"
#include "messenger.hpp"
#include "rng.hpp"
#include "system.hpp"
#include "neighbour_list.hpp"
#include "value.hpp"

#include "constraint.hpp"
#include "constrainer.hpp"
#include "constraint_cylinder.hpp"
#include "constraint_ellipsoid.hpp"
#include "constraint_gaussian_bump.hpp"
#include "constraint_gyroid.hpp"
#include "constraint_hourglass.hpp"
#include "constraint_none.hpp"
#include "constraint_peanut.hpp"
#include "constraint_plane.hpp"
#include "constraint_saddle.hpp"
#include "constraint_slab.hpp"
#include "constraint_sphere.hpp"
#include "constraint_torus.hpp"

#include "potential.hpp"
#include "pair_soft_potential.hpp"
#include "pair_lj_potential.hpp"
#include "pair_coulomb_potential.hpp"
#include "pair_rod_potential.hpp"
#include "pair_ljrod_potential.hpp"
#include "bond_harmonic_potential.hpp"
#include "bond_fene_potential.hpp"
#include "angle_cosine_potential.hpp"
#include "external_gravity_potential.hpp"
#include "external_self_propulsion.hpp"

#include "aligner.hpp"
#include "pair_polar_aligner.hpp"
#include "pair_nematic_aligner.hpp"
#include "pair_vicsek_aligner.hpp"
#include "external_ajpolar_aligner.hpp"
#include "external_ajnematic_aligner.hpp"
#include "external_tangent_aligner.hpp"

#include "integrator.hpp"
#include "integrator_brownian_align.hpp"
#include "integrator_brownian_pos.hpp"
#include "integrator_brownian_sphere.hpp"
#include "integrator_fire.hpp"
#include "integrator_langevin.hpp"
#include "integrator_vicsek.hpp"

#include "population.hpp"

// SAMoS writes snapshots and logs to files during a run. The page reads the state between runs instead.
class Dump { public: void dump(int) { } };
class Logger { public: void log() { } };
typedef std::shared_ptr<Dump> DumpPtr;
typedef std::shared_ptr<Logger> LoggerPtr;

#endif
