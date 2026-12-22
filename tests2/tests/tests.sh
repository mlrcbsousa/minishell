#!/bin/bash

echo "Error output tests."
echo 'echo hello world >> file.txt' | ./unix-shell

# echo "Tests."
# ./unix-shell

# echo "Leaks."
# valgrind --tool=memcheck --leak-check=yes --show-reachable=yes \
# 					--num-callers=20 --track-fds=yes ./unix-shell
