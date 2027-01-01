#!/usr/bin/env bash
# 從台灣的 OpenStreetMap 圖資檔取出台北市的店家、行政區和車站。
# 用法：scripts/osm.sh <taiwan.osm.pbf> <輸出資料夾>
set -euo pipefail
in=$1 out=$2 tmp=$(mktemp -d); mkdir -p "$out"
export_points() { osmium export "$1" -u type_id -f geojsonseq -x print_record_separator=false --geometry-types=point,polygon -o "$2" -O; }
osmium extract -b 121.44,24.95,121.68,25.22 -s smart "$in" -o "$tmp/area.osm.pbf"
osmium tags-filter "$tmp/area.osm.pbf" nwr/amenity=restaurant,cafe,fast_food,bar,pub,food_court,ice_cream,biergarten -o "$tmp/food.osm.pbf"
osmium tags-filter "$tmp/area.osm.pbf" r/admin_level=7 -o "$tmp/zones.osm.pbf"
osmium tags-filter "$tmp/area.osm.pbf" n/railway=station n/station=subway -o "$tmp/stations.osm.pbf"
export_points "$tmp/food.osm.pbf" "$out/food.jsonl"
export_points "$tmp/zones.osm.pbf" "$out/districts.jsonl"
export_points "$tmp/stations.osm.pbf" "$out/stations.jsonl"
osmium fileinfo -g header.option.osmosis_replication_timestamp "$in" > "$out/osm_date.txt"
