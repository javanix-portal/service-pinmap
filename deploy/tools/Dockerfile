# Ops tools as one image: they run as Kubernetes Jobs from the Helm chart (tiles and map assets, GeoNames) and, on a workstation,
# with `docker run`. The host needs nothing but Docker.
# base images are pinned by digest (the tag is the human-readable part); Dependabot (docker) proposes the updates
FROM protomaps/go-pmtiles:v1.31.2@sha256:06574f01f55a78f78f887bc7ebf729a5c093c0d6e17d9876300cfcb0758b59d3 AS pmtiles

FROM alpine:3.25@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc
RUN apk add --no-cache bash ca-certificates coreutils curl jq postgresql17-client tar unzip \
    && addgroup -S tools && adduser -S -u 10001 tools -G tools
COPY --from=pmtiles /go-pmtiles /usr/local/bin/pmtiles
COPY net.sh tiles.sh map-assets.sh load-map.sh geonames.sh geonames.sql pgpass.sh /opt/tools/
RUN chmod +x /opt/tools/*.sh
WORKDIR /opt/tools
# numeric uid: the chart sets runAsNonRoot, which the kubelet can only verify for a number
USER 10001
