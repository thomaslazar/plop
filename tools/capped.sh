#!/bin/sh
# Runs a command with at most 2 GB of memory, so that one that runs wild is killed alone and not the whole desktop.
exec systemd-run --user --scope --quiet --collect -p MemoryMax=2G -p MemorySwapMax=0 "$@"
