/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE).
 *
 * Replaces the class RNG of SAMoS, which needs the GNU Scientific Library. It gives the same numbers:
 * the Mersenne Twister MT19937 of Matsumoto and Nishimura, seeded as in GSL, and normal deviates from the
 * polar Box-Muller method. tests/test_engine.cpp compares them with values from GSL. */

#ifndef __RNG_H__
#define __RNG_H__

#include <cstdint>
#include <memory>

using std::shared_ptr;

class RNG
{
public:
  explicit RNG(int seed);
  double drnd();                    //!< Uniform in [0, 1)
  int lrnd(int N);                  //!< Integer from 0 to N - 1
  double gauss_rng(double sigma);   //!< Normal with standard deviation sigma

private:
  std::uint32_t next();
  static const int SIZE = 624;
  std::uint32_t m_state[SIZE];
  int m_at;
};

typedef shared_ptr<RNG> RNGPtr;

#endif
