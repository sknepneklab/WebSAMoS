/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE). */

#include "rng.hpp"

#include <cmath>

RNG::RNG(int seed) : m_at(SIZE)
{
  // GSL takes the seed as an unsigned long and replaces 0 by 4357. Only its lower 32 bits matter.
  m_state[0] = seed == 0 ? 4357u : static_cast<std::uint32_t>(seed);
  for (int i = 1; i < SIZE; i++)
    m_state[i] = 1812433253u*(m_state[i-1] ^ (m_state[i-1] >> 30)) + static_cast<std::uint32_t>(i);
}

std::uint32_t RNG::next()
{
  const int M = 397;
  if (m_at >= SIZE)
  {
    for (int k = 0; k < SIZE; k++)
    {
      std::uint32_t y = (m_state[k] & 0x80000000u) | (m_state[(k+1) % SIZE] & 0x7fffffffu);
      m_state[k] = m_state[(k+M) % SIZE] ^ (y >> 1) ^ ((y & 1u) ? 0x9908b0dfu : 0u);
    }
    m_at = 0;
  }
  std::uint32_t k = m_state[m_at++];
  k ^= k >> 11;
  k ^= (k << 7) & 0x9d2c5680u;
  k ^= (k << 15) & 0xefc60000u;
  k ^= k >> 18;
  return k;
}

double RNG::drnd() { return this->next()/4294967296.0; }

int RNG::lrnd(int N) { return static_cast<int>(N*this->drnd()); }

double RNG::gauss_rng(double sigma)
{
  double x, y, r2;
  auto positive = [this]() { double u; do u = this->drnd(); while (u == 0.0); return u; };
  do
  {
    x = -1.0 + 2.0*positive();
    y = -1.0 + 2.0*positive();
    r2 = x*x + y*y;
  } while (r2 > 1.0 || r2 == 0.0);
  return sigma*y*std::sqrt(-2.0*std::log(r2)/r2);
}
