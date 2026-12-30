import free from './free.js';
import mips from './mips.js';
import mixture from './mixture.js';
import polymers from './polymers.js';
import nematic from './nematic.js';
import rods from './rods.js';
import selfalignment from './selfalignment.js';
import jamming from './jamming.js';
import vicsek from './vicsek.js';
import bands from './bands.js';
import flock from './flock.js';
import gradual from './gradual.js';
import bothways from './bothways.js';
import curved from './curved.js';
import bulk from './bulk.js';
import sphere from './sphere.js';
import surfaces from './surfaces.js';
import sediment from './sediment.js';
import thomson from './thomson.js';
import lennardjones from './lennardjones.js';

/** As they are listed on the page */
export const EXAMPLE_GROUPS = [
  ['Active matter in the plane', [free, mips, mixture, polymers, nematic, rods, selfalignment, jamming]],
  ['The Vicsek model and its relatives', [vicsek, bands, flock, gradual, bothways, curved]],
  ['In space and on curved surfaces', [bulk, sediment, sphere, surfaces]],
  ['Without activity', [thomson, lennardjones]],
];
export const EXAMPLES = EXAMPLE_GROUPS.flatMap(([, list]) => list);
