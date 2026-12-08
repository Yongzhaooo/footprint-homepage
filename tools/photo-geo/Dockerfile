FROM alpine:3.22
RUN apk add --no-cache exiftool python3 \
 && wget -qO /tmp/c.zip https://download.geonames.org/export/dump/cities5000.zip \
 && unzip -q /tmp/c.zip -d /opt && rm /tmp/c.zip
COPY geo.py /geo.py
USER 1000:100
ENTRYPOINT ["python3", "/geo.py"]
