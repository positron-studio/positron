# The Pi's GLES runner in an arm64 Debian container, on Mesa's llvmpipe: proves the API and the shaders, not V3D speed.
#   docker build -t positron-passes rig/vis
#   node rig/vis/pass-feed.mjs figure 60 | docker run --rm -i positron-passes > frames.rgba
FROM --platform=linux/arm64 debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
      gcc libc6-dev libegl1-mesa-dev libgles2-mesa-dev libgbm-dev libdrm-dev libegl-mesa0 libgl1-mesa-dri \
    && rm -rf /var/lib/apt/lists/*
COPY passes.c kms.c kms.h /src/
RUN gcc -O2 -Wall -o /usr/local/bin/passes /src/passes.c /src/kms.c -I/usr/include/libdrm -lEGL -lGLESv2 -lgbm -ldrm -lm
ENV LIBGL_ALWAYS_SOFTWARE=1
ENTRYPOINT ["/usr/local/bin/passes"]
