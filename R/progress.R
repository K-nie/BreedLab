# Saving a learner's progress. No password and no email are needed: each learner gets a short
# learner code (kept in their browser, and shown so they can carry on from another device). Only
# progress is stored: which lessons were read, quiz scores and lab scores.
#
# Storage: Postgres when DATABASE_URL is set (the hosted app), otherwise a local SQLite file.

CODE_ALPHABET <- strsplit("ABCDEFGHJKMNPQRSTUVWXYZ23456789", "")[[1]]  # no 0/O, 1/I/L

new_learner_code <- function() {
  paste0("BL-", paste(sample(CODE_ALPHABET, 4, TRUE), collapse = ""), "-",
    paste(sample(CODE_ALPHABET, 4, TRUE), collapse = ""))
}

valid_learner_code <- function(x) {
  is.character(x) && length(x) == 1 && grepl(sprintf("^BL-[%1$s]{4}-[%1$s]{4}$", paste(CODE_ALPHABET, collapse = "")), x)
}

#' Tidy what a learner types: upper case, spaces removed, "BL-" added if left out.
clean_learner_code <- function(x) {
  x <- toupper(gsub("[^A-Za-z0-9]", "", x %||% ""))
  x <- sub("^BL", "", x)
  if (nchar(x) != 8) return(NA_character_)
  paste0("BL-", substr(x, 1, 4), "-", substr(x, 5, 8))
}

store_open <- function(path = file.path("data", "local", "breedlab.sqlite")) {
  url <- Sys.getenv("DATABASE_URL")
  con <- if (nzchar(url) && requireNamespace("RPostgres", quietly = TRUE)) {
    DBI::dbConnect(RPostgres::Postgres(), dbname = url)
  } else {
    dir.create(dirname(path), recursive = TRUE, showWarnings = FALSE)
    DBI::dbConnect(RSQLite::SQLite(), path)
  }
  DBI::dbExecute(con, "CREATE TABLE IF NOT EXISTS bl_learner (code TEXT PRIMARY KEY, created TEXT NOT NULL)")
  DBI::dbExecute(con, paste("CREATE TABLE IF NOT EXISTS bl_progress (code TEXT NOT NULL, lesson TEXT NOT NULL,",
    "kind TEXT NOT NULL, score REAL, total REAL, at TEXT NOT NULL)"))
  con
}

store_close <- function(con) try(DBI::dbDisconnect(con), silent = TRUE)

learner_exists <- function(con, code) {
  nrow(q_get(con, "SELECT code FROM bl_learner WHERE code = $1", params = list(code))) > 0
}

learner_create <- function(con) {
  repeat {
    code <- new_learner_code()
    if (!learner_exists(con, code)) break
  }
  q_exec(con, "INSERT INTO bl_learner (code, created) VALUES ($1, $2)",
    params = list(code, format(Sys.time(), "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")))
  code
}

#' Record one event: kind is "read", "quiz" or "lab".
progress_add <- function(con, code, lesson, kind, score = NA_real_, total = NA_real_) {
  stopifnot(kind %in% c("read", "quiz", "lab"))
  q_exec(con, "INSERT INTO bl_progress (code, lesson, kind, score, total, at) VALUES ($1, $2, $3, $4, $5, $6)",
    params = list(code, lesson, kind, as.numeric(score), as.numeric(total),
      format(Sys.time(), "%Y-%m-%dT%H:%M:%SZ", tz = "UTC")))
  invisible(TRUE)
}

#' One row per lesson: read yet, best quiz %, best lab %.
progress_summary <- function(con, code, lesson_ids) {
  d <- q_get(con, "SELECT lesson, kind, score, total FROM bl_progress WHERE code = $1", params = list(code))
  best <- function(id, k) {
    x <- d[d$lesson == id & d$kind == k & !is.na(d$total) & d$total > 0, , drop = FALSE]
    if (!nrow(x)) NA_real_ else round(100 * max(x$score / x$total))
  }
  data.frame(lesson = lesson_ids,
    read = vapply(lesson_ids, function(id) any(d$lesson == id & d$kind == "read"), logical(1)),
    quiz = vapply(lesson_ids, best, 0, k = "quiz"),
    lab = vapply(lesson_ids, best, 0, k = "lab"),
    row.names = NULL)
}

#' A lesson counts as done when it was read and the quiz reached 60% (and the lab, if it has one).
lesson_done <- function(row, has_lab = FALSE) {
  isTRUE(row$read) && isTRUE(row$quiz >= 60) && (!has_lab || isTRUE(row$lab >= 60))
}

# Postgres uses $1, $2 placeholders; SQLite uses ?. Queries are written for Postgres and converted.
q_sql <- function(con, sql) if (inherits(con, "SQLiteConnection")) gsub("\\$[0-9]+", "?", sql) else sql
q_get <- function(con, sql, params) DBI::dbGetQuery(con, q_sql(con, sql), params = params)
q_exec <- function(con, sql, params) DBI::dbExecute(con, q_sql(con, sql), params = params)
