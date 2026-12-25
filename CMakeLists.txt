# The engine alone: the parts of SAMoS it uses and a thin layer on top. It needs only a C++17 compiler.
# The same file builds it natively and, through emcmake, for WebAssembly.

cmake_minimum_required(VERSION 3.16)
project(WebSAMoS CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

set(SAMOS ${CMAKE_CURRENT_SOURCE_DIR}/engine/samos)
file(GLOB_RECURSE SAMOS_SOURCES CONFIGURE_DEPENDS ${SAMOS}/src/*.cpp)
file(GLOB_RECURSE SAMOS_HEADERS CONFIGURE_DEPENDS ${SAMOS}/src/*.hpp)
set(SAMOS_FOLDERS "")
foreach(header ${SAMOS_HEADERS})
  get_filename_component(folder ${header} DIRECTORY)
  list(APPEND SAMOS_FOLDERS ${folder})
endforeach()
list(REMOVE_DUPLICATES SAMOS_FOLDERS)

add_library(websamos STATIC engine/src/engine.cpp engine/src/register.cpp engine/shims/rng.cpp ${SAMOS_SOURCES})
# The headers in shims stand in for those of SAMoS that need GSL, zlib or files.
target_include_directories(websamos PUBLIC engine/shims engine/src)
target_include_directories(websamos SYSTEM PUBLIC ${SAMOS_FOLDERS} ${SAMOS}/third_party)
set_source_files_properties(engine/src/engine.cpp engine/src/register.cpp engine/shims/rng.cpp PROPERTIES COMPILE_OPTIONS "-Wall;-Wextra")
set_source_files_properties(${SAMOS_SOURCES} PROPERTIES COMPILE_OPTIONS "-w")
target_compile_options(websamos PRIVATE $<$<CONFIG:Release>:-O3>)

if(EMSCRIPTEN)
  target_compile_options(websamos PUBLIC -fwasm-exceptions)
  target_link_options(websamos PUBLIC -fwasm-exceptions -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=1MB)
endif()

enable_testing()
add_executable(engine_tests engine/tests/test_engine.cpp)
target_link_libraries(engine_tests websamos)
add_test(NAME engine COMMAND engine_tests)

if(EMSCRIPTEN)
  target_link_options(engine_tests PRIVATE -sEXIT_RUNTIME=1)
  # The module for the web page: websamos.mjs and websamos.wasm
  add_executable(websamos_module engine/bindings/bindings.cpp)
  set_target_properties(websamos_module PROPERTIES OUTPUT_NAME websamos SUFFIX .mjs)
  target_link_libraries(websamos_module websamos embind)
  target_link_options(websamos_module PRIVATE
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createWebSAMoS -sENVIRONMENT=web,worker,node -sFILESYSTEM=0)
endif()
