# QGIS 3.40 LTR de Debian 13, natif arm64 et amd64. Sert au projet QGIS et au script de traitement, sans écran.
# Le Python est celui de Debian (3.13) : python3-qgis est compilé pour lui.
FROM debian:trixie-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends qgis-providers python3-qgis ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV QT_QPA_PLATFORM=offscreen \
    PYTHONPATH=/usr/share/qgis/python/plugins \
    XDG_RUNTIME_DIR=/tmp/runtime
RUN mkdir -p /tmp/runtime && chmod 700 /tmp/runtime
WORKDIR /app
