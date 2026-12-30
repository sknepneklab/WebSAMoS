#!/bin/bash
# Copies the parts of SAMoS that the engine uses from a checkout of SAMoS into engine/samos.
# The files are not changed. What the engine replaces is in engine/shims.
#
# Usage: tools/update_samos.sh <folder with SAMoS>

set -euo pipefail
from=$(cd "${1:?Give the folder with SAMoS}" && pwd)
cd "$(dirname "$0")/.."
to=engine/samos

files="
  system/{angle,bond,box,cell,cell_list,configuration,defaults,edge,face,group,matrix3d,mesh,neighbour_list,particle,quaternion,system,value,vector3d,vertex}
  simulation/{managers,registry,simulation}
  utils/{class_factory,factory_types,format,params,register,register_values,string_utils}
  population/population
  constraints/{constrainer,constraint,constraint_cylinder,constraint_ellipsoid,constraint_gaussian_bump,constraint_gyroid,constraint_hourglass,constraint_none,constraint_peanut,constraint_plane,constraint_saddle,constraint_slab,constraint_sphere,constraint_torus}
  integrators/{integrator,integrator_brownian_align,integrator_brownian_body,integrator_brownian_pos,integrator_brownian_sphere,integrator_fire,integrator_langevin,integrator_vicsek}
  potentials/potential
  potentials/pair/{pair_potential,pair_soft_potential,pair_lj_potential,pair_coulomb_potential,pair_rod_potential,pair_ljrod_potential}
  potentials/bond/{bond_potential,bond_harmonic_potential,bond_fene_potential}
  potentials/angle/{angle_potential,angle_cosine_potential}
  potentials/external/{external_potential,external_gravity_potential,external_self_propulsion}
  aligner/aligner
  aligner/pair/{pair_aligner,pair_polar_aligner,pair_nematic_aligner,pair_vicsek_aligner}
  aligner/external/{external_aligner,external_ajpolar_aligner,external_ajnematic_aligner,external_tangent_aligner}
"
rm -rf "$to/src" "$to/third_party"
copied=(third_party/nlohmann LICENSE.txt)
for name in $(eval echo $files); do
  mkdir -p "$to/src/$(dirname "$name")"
  found=0
  for extension in hpp cpp; do
    if [ -f "$from/src/$name.$extension" ]; then cp "$from/src/$name.$extension" "$to/src/$name.$extension"; copied+=("src/$name.$extension"); found=1; fi
  done
  [ $found = 1 ] || { echo "SAMoS has no $name"; exit 1; }
done
mkdir -p "$to/third_party/nlohmann"
cp "$from"/third_party/nlohmann/* "$to/third_party/nlohmann/"
cp "$from/LICENSE.txt" "$to/LICENSE.txt"
{
  echo "Copied from SAMoS (https://github.com/sknepneklab/SAMoS) by tools/update_samos.sh. Do not edit here."
  echo "commit $(git -C "$from" rev-parse HEAD) $(git -C "$from" log -1 --format=%cs)"
  [ -z "$(git -C "$from" status --porcelain -- "${copied[@]}")" ] || echo "with changes that are not committed"
} > "$to/VERSION"
cat "$to/VERSION"
