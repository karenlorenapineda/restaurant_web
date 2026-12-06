#!/bin/sh
set -eu
umask 077
mkdir -p /private /public
if [ ! -s /private/backend.key ] || [ ! -s /public/backend.crt ]; then
  openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -keyout /private/backend.key -out /public/backend.crt \
    -subj '/CN=backend' \
    -addext 'subjectAltName=DNS:backend,DNS:localhost,IP:127.0.0.1' \
    -addext 'basicConstraints=critical,CA:TRUE' \
    -addext 'extendedKeyUsage=serverAuth'
fi
chmod 755 /private /public
chown 1000:1000 /private/backend.key
chmod 600 /private/backend.key
chmod 644 /public/backend.crt
