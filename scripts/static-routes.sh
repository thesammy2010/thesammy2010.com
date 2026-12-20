#!/bin/sh
# Gives pages linked from outside the site an index.html of their own in the
# build, so GitHub Pages answers them with a 200 rather than through
# 404.html. Only /squash is left, whose page sends old links on to
# squash.thesammy2010.com wherever Cloudflare's redirect doesn't.
set -eu

for route in squash; do
    mkdir -p "build/$route"
    cp build/index.html "build/$route/index.html"
done
