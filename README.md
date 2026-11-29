# BreedLab

Learn field trial design and analysis by doing it. Short lessons, quizzes and marked labs on virtual
African fields, built first for MSc students at WACCI, University of Ghana.

Run locally: `shiny::runApp(".")`. Tests: `testthat::test_dir("tests/testthat")`.

Settings (environment variables):

- `DATABASE_URL`: Postgres connection for saved progress. Empty = local SQLite file in `data/local/`.

Lessons live in `lessons/L01.yml` to `lessons/L10.yml` (Markdown inside YAML). A lesson with
`status: ready` must have sections and at least three quiz questions; the tests check every file.

Private software. Copyright Benjamin Narh-Madey. All rights reserved.
