# Live sources for the Finland talk, "patching anything" (2026-11-29)

Asked: *"locate locus sonus and kiwiradio's. i want to to the pres for finlad for "patchin anything" and want
interesting realtime sources"*. Read from the two public directories on 2026-11-29 about 16:40 GMT. No stream, mount
or receiver was opened: the lists are directory pages, not anybody's audio. Which sources are up on the day is a
question for the day.

## How each one reaches a page (INFERRED, not measured)

| | Locus Sonus | KiwiSDR |
| --- | --- | --- |
| what | volunteer open microphones, always on, 41 active | volunteer HF receivers 0 to 30 MHz, 833 listed, about 20 in Finland |
| transport | Icecast MP3 or Ogg over HTTPS, mostly `locus.creacast.com:9443` | the Kiwi's own WebSocket protocol, mostly plain `http` on port 8073 |
| list | `https://locusonus.org/soundmap/list/active/json/name` (JSON: name, url, lat, lng, city, country) | `http://rx.linkfanel.net/kiwisdr_com.js` (generated from `kiwisdr.com/public/`) |
| cost to the owner | one listener on their mount | one of 3 to 8 user slots; several Finnish ones were full when read |
| into the bay | an `<audio>` source; WebAudio analysis needs CORS on the mount, NOT CHECKED (rule on probing mounts) | an `http` Kiwi cannot be reached from an `https` page; needs a ws proxy, or the Kiwi's own tab into a line in |
| terms | asks for a credit: *"If you are using locustream open mikes for an artistic project, please remember to mention Locus Sonus (locusonus.org)."* The full terms load only inside their player script and were NOT read | each owner's own; most ask nothing beyond fair use of a slot |

So for a talk: one source opened by a person at the moment it is shown, closed after. The safe fallback on stage is a
recording made the same way the day before (`plans/plan-v2in-for-positron.md` section 8 has the Kiwi recorder).

## Locus Sonus, the ones worth showing

None is in Finland or Estonia. The nearest are on the Baltic and in Poland.

| mic | where | why it is interesting | stream |
| --- | --- | --- | --- |
| island koos listening station | Koos, Greifswald, Germany (Baltic coast) | the Baltic, the same sea as Helsinki | `https://radio.aporee.org:8443/koosmic` |
| amsterdam hydrophile 1 and 5 | Amsterdam canals | hydrophones, sound under water | `https://locus.creacast.com:9443/amsterdam_hydrophile_1.mp3`, `..._5.mp3` |
| ortler end der welt ferner | Ortler glacier, South Tyrol | a microphone on a glacier | `https://locus.creacast.com:9443/ortler_end_der_welt_ferner.mp3` |
| otsuchi otohama | Otsuchi, Japan (the 2011 tsunami coast) | University of Tokyo CyberForest, also nagano and yamanakako | `http://mp3s.nc.u-tokyo.ac.jp/OTSUCHI_CyberForest.mp3` |
| kyoto cyberforesthydro | Kyoto, Japan | a forest hydrophone | `https://locus.creacast.com:9443/kyoto_cyberforesthydro.mp3` |
| jasper ridge birdcast | Stanford, California | birds, at night in Finland it is morning there | `https://locus.creacast.com:9443/jasper_ridge_birdcast.mp3` |
| acra wave farm | Acra, New York | Wave Farm's pond, a radio art station | `https://locus.creacast.com:9443/acra_wave_farm.mp3` |
| bristol lightship | Bristol, UK | a moored lightship | `https://locus.creacast.com:9443/bristol_lightship.mp3` |
| pigeon loft | near Sheffield, UK | a pigeon loft | `https://locus.creacast.com:9443/pigeon_loft.mp3` |
| krakow nowy prokocim, zalubice nowe | Poland | a city street and a summer house | `http://kazpar.pl:8888/outside_krakow`, `https://locus.creacast.com:9443/zalubice_nowe_summer_house.mp3` |

The full list of 41 comes back from the JSON above at any time.

## KiwiSDR in Finland, and a few far ones

Users are what was connected when read, out of the slots the owner offers.

| receiver | where | antenna | url | users |
| --- | --- | --- | --- | --- |
| SDXL-PAL, Finnish DX Association | Pallas, Enontekiö, Lapland | NTi MegaDipol | `http://pallas-kiwi.ddns.net:8073` | 4/8 |
| SDR-PAL-1 | Pallas, Lapland | NTi MegaLoop | `http://pallas-kiwi-2.ddns.net:8074` | 1/8 |
| Karelia MW DX | Joensuu | Beverage 600 m 95° by day, 400 m 295° by night | `http://kareliamwdx.ddns.net:8074` | 2/8 |
| Karelia SW DX | Joensuu | wire, 300 m 55° | `http://kareliaswdx.ddns.net:8073` | 3/4 |
| SDXL-LOH1 | Lohja | 400 m Beverage at 308°, towards North America | `http://sdxl-loh.ddns.net:8073` | 2/8 |
| SDXL-PAR | Parainen, the archipelago | 80 m horizontal loop | `http://oh1rj.proxy.kiwisdr.com` | 1/4 |
| SDXL-VIR | Virrat | 170 m on a bog, 250° | `http://sdxlkiwi7.proxy.kiwisdr.com` | 0/8 |
| SDXL-IIT OH2BUA | Iitti | 2.8 m loop | `http://oh2bua.fi:8073` | 5/8 |
| aprs.fi | Kuopio | Bonito Megaloop FX | `http://kiwi-kuo.aprs.fi:8073` | 4/8 |
| TreDXK #3 | Tampere | active loop east west | `http://tredxk.no-ip.org:8075` | 4/8 |
| OH3AA Hämeenlinna radio amateurs | Hämeenlinna | crossed loops | `http://oh3aa.ddns.net:18073` | 0/4 |
| PSO Kotka | Kotka | 3.1 m loop | `http://kotisauna.psokotka.com:9001` | 4/8 |
| OH2MOH Viestikallio | Artjärvi | log periodic | `http://oh2moh.proxy.kiwisdr.com` | 0/4 |
| ES-SWL | Tallinn | 30 m delta loop | `http://21712.proxy.kiwisdr.com` | 1/1, ONE slot: leave it alone |
| Siknäs Fortress SK2HG | Siknäs, Sweden | military wideband dipole | `http://kiwisdr.sk2hg.se:8073` | 6/8 |
| SM2BYC | Haparanda, Sweden, at the Finnish border | active whip | `http://sm2byc.ddns.net:8073` | 8/8 |
| Krokur | Sauðárkrókur, Iceland | | `http://23208.proxy.kiwisdr.com` | 1/8 |
| Flores island | Azores | optimised VLF to MF | `http://22948.proxy.kiwisdr.com` | 2/4 |

Also full or nearly when read: RHA Raisio (4/4), OH5AE Elimäki (7/7), OH5LIZ Kouvola (3/3, its 500 m wire broken).

## What a Finnish audience would hear (INFERRED)

Finland has no medium wave broadcasting left, so by day MW on a Finnish Kiwi is mostly empty. Things that are there:
long wave and the time signals (DCF77 77.5 kHz, a steady clock), aircraft and ship weather on HF, NDB beacons (OH5LIZ is
set up for them), shortwave broadcasters, and at night the European skywave MW band. Pallas in Lapland under an aurora
sounds different from Lohja aimed at North America, and that contrast is the demo. One evening by a person in a
browser at the Kiwi's own page answers what is really there, before anything is built.

## For "patching anything"

The point both sources make: a microphone on a glacier and a radio in Lapland are ports like any other. In the bay each
is a site with one `audio-out`, and the patch is a link from it to whatever the room has (granulator, MEM, a visual).
Built today: `/radio/mem/` takes recordings and any audio input, not a live Kiwi. Not built: a live Kiwi or Locus
Sonus source node; it needs the CORS check (Locus Sonus) or a proxy (Kiwi), both to be done by a person once.

## Built the same day (2026-11-29)

- **https://positron.studio/radio/world/** plays a Locus Sonus mic on a press, and a Finnish Kiwi through
  `workers/kiwi` (`kiwi.positron.studio`): a frame-for-frame WebSocket pass-through, listed receivers only, the page's
  origin only. One page is one slot on the receiver.
- **Kiwi protocol, MEASURED on Virrat:** `ws://host:8073/<ms>/SND`, `SET auth t=kiwi p=`, the receiver answers
  `audio_rate=12000`; with `SET compression=0` each `SND` frame is 1034 bytes (tag 3, flags 1, sequence 4 LE,
  S-meter 2 BE as dBm = v/10 - 127, then 512 samples of 16-bit big-endian PCM), about 16 frames a second.
  A `*.proxy.kiwisdr.com` name answers 307 to port 8073. Through the pass-through: 120 frames in 8 s.
- **Locus Sonus history:** 1,338 mics ever listed (`/soundmap/list/all/json/name`), 41 live. Finnish ones exist and
  were offline: Helsinki Sipoonkorpi, Iisalmi, Kainuu Mustarinda. The live list answers `access-control-allow-origin:
  *`, so the page's refresh button asks it directly.

## More live sources, checked (2026-11-29 evening)

Read by a background agent: docs and list pages, at most one request per JSON endpoint with `Origin:
https://positron.studio`, no audio or video stream opened. MEASURED = request made, READ = docs.

| source | verdict | endpoint | CORS | licence or terms |
| --- | --- | --- | --- | --- |
| Digitraffic AIS (ships) | open, best of the set | `https://meri.digitraffic.fi/api/ais/v1/locations?latitude=60.1&longitude=24.95&radius=20`, MQTT `wss://meri.digitraffic.fi:443/mqtt` `vessels-v2/#` | `*` MEASURED | CC BY 4.0; gzip required; send `Digitraffic-User` (no personal data); 60 req/min per IP without it |
| HSL vehicles (Helsinki buses, trams, metro, ferries) | open, about 1 Hz per vehicle | MQTT `wss://mqtt.hsl.fi:443/` `/hfp/v2/journey/#` | browser MQTT, READ | no auth, READ |
| Digitraffic trains | open | `https://rata.digitraffic.fi/api/v1/train-locations/latest/` (train 11 at 152 km/h when read) | `*` MEASURED, max-age 5 | CC BY 4.0 |
| FMI magnetometers (aurora, 12 stations) | open, per minute | `https://opendata.fmi.fi/wfs?...storedquery_id=fmi::observations::magnetometer::simple` (use `bbox` or `place`; a guessed fmisid returned 0 rows) | `*` MEASURED | CC BY 4.0 |
| FMI lightning | open, under a minute late | same WFS, `fmi::observations::lightning::simple` | `*` | CC BY 4.0 |
| adsb.lol (aircraft) | needs the proxy | `https://api.adsb.lol/v2/lat/60.3172/lon/24.9633/dist/25` (a Finnair A319 descending, MEASURED) | none | ODbL; 500 req/day per IP without a key |
| OpenSky (aircraft) | needs the proxy | `https://opensky-network.org/api/states/all?lamin=59.9&lomin=24.3&lamax=60.6&lomax=25.6` | own origin only | 400 credits/day anonymous |
| websdr.fi (OH1E, Ulvila/Pori) | list via proxy, audio only in its own page | list `http://websdr.ewi.utwente.nl/~~websdrlistk?v=1&fmt=2&chseq=0` (128 receivers) | none, http | no protocol or terms published; ask PA3FWM before using the audio elsewhere |
| OpenWebRX in Finland | directory only | rx.oh6ah.fi (Seinäjoki), rx.oh6ac.net (Lapua), vuhf.haapapelto.net, OH6KK, OH1CIN | | per receiver |
| Orcasound (hydrophones, Salish Sea) | usable | `https://live.orcasound.net/api/json/feeds`, HLS `<node>/hls/<ts>/live.m3u8` on S3 | list `*`, bucket not checked | CC BY-NC-SA 4.0 |
| radio aporee | one archive stream, no live mic list, no API | | | per recording CC |
| LiveATC EFHK | NO: no feed, and Finnish law protects aviation radio from listening and forwarding (Fintraffic) | | | |
| Broadcastify | NO: forbids relay, re-streaming, embedding | | | |
| Blitzortung | NO for this: not from frequented sites or apps | | | use FMI lightning |
| Raspberry Shake | NO live: FDSN is 30 min late, real-time redistribution forbidden | | | |
| airplanes.live | 403 until written to | | | |

Top five for Finland: Digitraffic ships, HSL vehicles, FMI magnetometers, Digitraffic trains, websdr.fi (only with the
operator's yes). The Finnish non-public radio rule also limits what a Kiwi or WebSDR may be tuned to on stage:
broadcast and amateur bands, not aviation or other non-public traffic.

## Orcasound added, Ocean Networks Canada and Koos checked (2026-11-29 night)

- **Orcasound, MEASURED:** the feed list (`https://live.orcasound.net/api/json/feeds`) has 6 visible hydrophones.
  Each node's `https://audio-orcasound-net.s3.amazonaws.com/<node>/latest.txt` holds the current session, and
  `<node>/hls/<session>/live.m3u8` is a growing HLS playlist of 10 s segments with no ENDLIST (Bush Point: 4,236
  segments, about 12 h). The bucket answers `access-control-allow-origin: *`. hls.js plays it from the live edge,
  so it is 30 s or more behind (INFERRED from 3 segments of 10 s, not measured). Played headless on Bush Point.
- **Ocean Networks Canada:** 8 live hydrophones (Saanich Inlet 92 m down to Cascadia Basin 2,660 m), but the audio
  plays inside their own dashboard embeds (`data.oceannetworks.ca/Dashboards/embed/id/411` to `414`); no stream address
  is in the page. Data downloads and the Oceans 3.0 API need a free account token. Not added.
- **Koos island:** the Greifswald Mire Centre says KoosMic *"transmits live and recorded soundscapes"* (solar powered,
  built winter 2024/25, part of radio aporee by Udo Noll). Which one plays at a given moment is not published.
