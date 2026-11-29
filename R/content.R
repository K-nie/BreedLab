# Course content: lessons are YAML files in lessons/ with Markdown text. This file loads and checks
# them, so a typing slip in a lesson file shows up in the tests rather than in front of a class.

LESSON_DIR <- "lessons"

#' Read every lesson file and return a list keyed by lesson id, in course order.
load_lessons <- function(dir = LESSON_DIR) {
  files <- sort(list.files(dir, pattern = "^L[0-9]{2}\\.yml$", full.names = TRUE))
  out <- lapply(files, function(f) {
    L <- yaml::yaml.load(paste(readLines(f, encoding = "UTF-8", warn = FALSE), collapse = "\n"))
    L$file <- basename(f)
    L$status <- L$status %||% "coming"
    L$quiz <- L$quiz %||% list()
    L
  })
  names(out) <- vapply(out, `[[`, "", "id")
  out[order(vapply(out, function(L) as.numeric(L$number), 0))]
}

`%||%` <- function(a, b) if (is.null(a)) b else a

#' Problems in one lesson, as a character vector (empty when the lesson is fine).
check_lesson <- function(L) {
  p <- character()
  for (f in c("id", "number", "title", "minutes", "summary")) if (is.null(L[[f]])) p <- c(p, paste("missing", f))
  if (!grepl("^L[0-9]{2}$", L$id %||% "")) p <- c(p, "id must look like L01")
  if (identical(L$status, "ready")) {
    if (!length(L$sections)) p <- c(p, "a ready lesson needs sections")
    if (length(L$quiz) < 3) p <- c(p, "a ready lesson needs at least 3 quiz questions")
  }
  for (i in seq_along(L$quiz)) {
    q <- L$quiz[[i]]
    if (is.null(q$q) || length(q$choices) < 2) p <- c(p, sprintf("quiz %d needs a question and 2+ choices", i))
    a <- q$answer
    if (is.null(a) || !is.numeric(a) || a < 1 || a > length(q$choices)) p <- c(p, sprintf("quiz %d answer out of range", i))
    if (is.null(q$why)) p <- c(p, sprintf("quiz %d needs an explanation", i))
  }
  p
}

COURSE <- list(
  id = "trials",
  title = "Field trials: design and analysis",
  blurb = paste("Plan, lay out, analyse and report a field trial, step by step, on virtual fields",
    "that behave like real African research stations. Every lab gives you your own data.")
)

#' Score one quiz attempt. `given` is a vector of chosen option numbers (NA when unanswered).
#' Returns per-question correctness and the total.
mark_quiz <- function(quiz, given) {
  given <- as.integer(given)
  right <- vapply(seq_along(quiz), function(i) isTRUE(given[i] == quiz[[i]]$answer), logical(1))
  list(correct = right, score = sum(right), total = length(quiz), pct = if (length(quiz)) round(100 * mean(right)) else 0)
}

#' Show choices in a fixed shuffled order per learner, so neighbours do not share a layout.
#' Returns the permutation of choice numbers.
choice_order <- function(n, seed_text) {
  s <- strtoi(substr(digest_hex(seed_text), 2, 8), 16L)
  withr_seed(s, sample.int(n))
}

digest_hex <- function(x) {
  # Small, dependency-free string hash (polynomial, modulo a prime), written as 8 hex digits.
  h <- 7
  for (b in as.integer(charToRaw(enc2utf8(x)))) h <- (h * 131 + b) %% 2147483647
  h <- (h * 48271) %% 2147483647  # final mix so similar strings spread out
  sprintf("%08x", as.integer(h))
}

withr_seed <- function(seed, code) {
  old <- if (exists(".Random.seed", globalenv())) get(".Random.seed", globalenv()) else NULL
  on.exit(if (is.null(old)) rm(".Random.seed", envir = globalenv()) else assign(".Random.seed", old, globalenv()))
  set.seed(seed)
  code
}
