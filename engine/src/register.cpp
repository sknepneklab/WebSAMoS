/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE).
 *
 * The objects that can be made by name, under the names they have in SAMoS (src/utils/register_*.cpp). */

#include "register.hpp"

void register_constraints(ConstraintMap& map)
{
  map["cylinder"] = factory<ConstraintCylinderPtr>();
  map["ellipsoid"] = factory<ConstraintEllipsoidPtr>();
  map["gaussian_bump"] = factory<ConstraintGaussianBumpPtr>();
  map["gyroid"] = factory<ConstraintGyroidPtr>();
  map["hourglass"] = factory<ConstraintHourglassPtr>();
  map["none"] = factory<ConstraintNonePtr>();
  map["peanut"] = factory<ConstraintPeanutPtr>();
  map["plane"] = factory<ConstraintPlanePtr>();
  map["saddle"] = factory<ConstraintSaddlePtr>();
  map["slab"] = factory<ConstraintSlabPtr>();
  map["sphere"] = factory<ConstraintSpherePtr>();
  map["torus"] = factory<ConstraintTorusPtr>();
}

void register_pair_potentials(PairPotentialMap& map)
{
  map["soft"] = factory<PairSoftPotentialPtr>();
  map["lj"] = factory<PairLJPotentialPtr>();
  map["coulomb"] = factory<PairCoulombPotentialPtr>();
  map["rod"] = factory<PairRodPotentialPtr>();
  map["ljrod"] = factory<PairLJRodPotentialPtr>();
}

void register_external_potentials(ExternalPotentialMap& map)
{
  map["gravity"] = factory<ExternalGravityPotentialPtr>();
  map["self_propulsion"] = factory<ExternalSelfPropulsionPtr>();
}

void register_bond_potentials(BondPotentialMap& map)
{
  map["harmonic"] = factory<BondHarmonicPotentialPtr>();
  map["fene"] = factory<BondFenePotentialPtr>();
}

void register_angle_potentials(AnglePotentialMap& map)
{
  map["cosine"] = factory<AngleCosinePotentialPtr>();
}

void register_pair_aligners(PairAlignerMap& map)
{
  map["polar"] = factory<PairPolarAlignPtr>();
  map["nematic"] = factory<PairNematicAlignPtr>();
  map["vicsek"] = factory<PairVicsekAlignPtr>();
}

void register_external_aligners(ExternalAlignerMap& map)
{
  map["ajpolar"] = factory<ExternalAJPolarAlignPtr>();
  map["ajnematic"] = factory<ExternalAJNematicAlignPtr>();
  map["tangent"] = factory<ExternalTangentAlignPtr>();
}

void register_integrators(IntegratorMap& map)
{
  map["brownian_pos"] = factory<IntegratorBrownianPosPtr>();
  map["brownian_align"] = factory<IntegratorBrownianAlignPtr>();
  map["brownian_sphere"] = factory<IntegratorBrownianSpherePtr>();
  map["langevin"] = factory<IntegratorLangevinPtr>();
  map["fire"] = factory<IntegratorFIREPtr>();
  map["vicsek"] = factory<IntegratorVicsekPtr>();
}

void register_populations(PopulationMap&) { }
