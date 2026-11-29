test_that("all ten lessons load in order and pass their checks", {
  L <- load_lessons(LESSON_DIR)
  expect_length(L, 10)
  expect_equal(unname(vapply(L, function(x) as.integer(x$number), 0L)), 1:10)
  for (x in L) expect_identical(check_lesson(x), character(), info = x$id)
})

test_that("lesson 1 is ready with sections, a quiz and exercises", {
  L1 <- load_lessons(LESSON_DIR)$L01
  expect_identical(L1$status, "ready")
  expect_gte(length(L1$sections), 4)
  expect_gte(length(L1$quiz), 5)
  expect_gte(length(L1$exercises), 2)
  for (s in L1$sections) expect_s3_class(md(s$body), "html")
})

test_that("check_lesson catches bad quiz answers", {
  bad <- list(id = "L99", number = 99, title = "x", minutes = 1, summary = "x", status = "ready",
    sections = list(list(title = "a", body = "b")),
    quiz = list(list(q = "q", choices = list("a", "b"), answer = 3, why = "w"),
                list(q = "q", choices = list("a", "b"), answer = 1),
                list(q = "q", choices = list("a"), answer = 1, why = "w")))
  p <- check_lesson(bad)
  expect_true(any(grepl("quiz 1 answer", p)))
  expect_true(any(grepl("quiz 2 needs an explanation", p)))
  expect_true(any(grepl("quiz 3 needs", p)))
})

test_that("quiz marking counts right answers and ignores blanks", {
  quiz <- list(list(answer = 1), list(answer = 2), list(answer = 1))
  m <- mark_quiz(quiz, c(1, NA, 2))
  expect_equal(m$score, 1); expect_equal(m$total, 3); expect_equal(m$pct, 33)
  expect_equal(mark_quiz(quiz, c(1, 2, 1))$pct, 100)
})

test_that("choice order is a fixed permutation per learner and question", {
  a <- choice_order(4, "BL-AAAA-BBBB L01 1")
  expect_setequal(a, 1:4)
  expect_identical(a, choice_order(4, "BL-AAAA-BBBB L01 1"))
  orders <- vapply(1:20, function(i) paste(choice_order(4, paste("code", i)), collapse = ""), "")
  expect_gt(length(unique(orders)), 3)
})
