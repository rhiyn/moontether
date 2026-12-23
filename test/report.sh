#!/bin/sh
# Runs the climbing bot on 24 towers, 6 processes at a time.
for i in 0 4 8 12 16 20; do node test/sim.test.js report $i $((i+4)) "$1" & done; wait
