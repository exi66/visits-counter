# visits-counter

A small Express service that renders an SVG visit counter badge.

## Usage

Embed the badge on a page whose host is listed in `ALLOWED_HOSTS`:

```html
<img src="https://counter.example.com/counter/my-page" alt="visits" />
```

Each request increments the counter named `my-page` and returns an SVG.

Query parameters:

| Parameter | Default | Description                                                                       |
| --------- | ------- | --------------------------------------------------------------------------------- |
| `color`   | `black` | Named color (`red`) or hex (`%23ff0000`)                                          |
| `size`    | `11px`  | Text size in `px` or `rem` (1rem = 16px), 1–1000px; a bare number means `px`      |
| `align`   | `left`  | `left`, `center` or `right`: position of the content in an area wider than needed |

The image size is calculated from the text size and the length of the number.
`align` has a visible effect only when the page makes the image wider than that,
so set both dimensions:

```html
<img
  src="https://counter.example.com/counter/my-page?align=right"
  width="200"
  height="14"
  alt="visits"
/>
```

`GET /` lists all counters.

## Configuration

| Variable        | Default          | Description                                                            |
| --------------- | ---------------- | ---------------------------------------------------------------------- |
| `ALLOWED_HOSTS` | `localhost`      | Comma-separated hosts allowed in `Referer`; subdomains are allowed too |
| `DB_PATH`       | `./data.sqlite3` | SQLite database file (`/data/data.sqlite3` in Docker)                  |
| `PORT`          | `3000`           | HTTP port                                                              |
| `DEBUG`         | unset            | Set to any value to enable request logging                             |

Migrations run automatically on startup.

## Development

```sh
npm install
npm start
npm test
npm run lint
npm run format
```

## Docker

```sh
docker build -t visits-counter .
docker run -d -p 3000:3000 -v counter-data:/data -e ALLOWED_HOSTS=example.com visits-counter
```
