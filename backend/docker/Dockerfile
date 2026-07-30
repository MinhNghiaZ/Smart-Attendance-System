FROM postgis/postgis:18-3.6
RUN apt-get update && apt-get install -y --no-install-recommends \
      build-essential git postgresql-server-dev-18 ca-certificates \
 && git clone --branch v0.8.3 https://github.com/pgvector/pgvector.git /tmp/pgvector \
 && cd /tmp/pgvector && make && make install \
 && cd / && rm -rf /tmp/pgvector \
 && apt-get purge -y build-essential git postgresql-server-dev-18 \
 && apt-get autoremove -y && apt-get clean