# KiFa C ABI reference (0.5 RC)
MIT; standalone ISO C11 implementation, no JS dependencies. MAP only, first-order discrete HMM, missing observation -1. Caller owns all arrays; supply actual valid contiguous array capacities. Return codes in header. Linux build:
```sh
cc -std=c11 -O2 -Wall -Wextra -Werror -shared -fPIC native/c/kifa.c -o libkifa.so -lm
```
CI compares its path probability and cost to exhaustive Python oracle. It is not an embedded hardware or production ABI certification. No posterior, N-gram, FFI packages or runtime resource deadlines in C yet.
