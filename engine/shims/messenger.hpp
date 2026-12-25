/* This file is part of WebSAMoS. Licence: GNU General Public License, version 3 (see LICENSE).
 *
 * Replaces the class Messenger of SAMoS, which writes a log file. A browser has no files, so warnings and
 * errors are kept in memory and everything else is dropped. */

#ifndef __MESSENGER_H__
#define __MESSENGER_H__

#include <iostream>
#include <map>
#include <memory>
#include <string>
#include <vector>

// The header of SAMoS passes these on, and other files rely on it.
#include "format.hpp"
#include "string_utils.hpp"

using std::cout;
using std::endl;
using std::map;
using std::ofstream;
using std::shared_ptr;
using std::string;
using samos::lexical_cast;
using samos::to_lower_copy;

class Messenger
{
public:
  enum MSG_TYPE { INFO, WARNING, ERROR };

  explicit Messenger(const string& = "") { }
  void add_config_file(const string&, const string&) { }
  void write_config(const string&, const string&) { }
  void add_config(const string&, const string&) { }

  void msg(const MSG_TYPE& type, const string& text)
  {
    if (type == ERROR) errors.push_back(text);
    else if (type == WARNING) warnings.push_back(text);
  }

  std::vector<string> errors, warnings;
};

typedef shared_ptr<Messenger> MessengerPtr;

#endif
