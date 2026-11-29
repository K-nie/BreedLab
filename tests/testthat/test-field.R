test_that("fields are reproducible per seed and slope runs downhill", {
  f1 <- make_field(42, rows = 4, cols = 6, slope = 1, patch_sd = 0)
  expect_identical(f1, make_field(42, rows = 4, cols = 6, slope = 1, patch_sd = 0))
  m <- tapply(f1$soil, f1$row, mean)
  expect_equal(as.vector(diff(m)), rep(1 / 3, 3), tolerance = 1e-9)
  expect_false(identical(make_field(1)$soil, make_field(2)$soil))
})

test_that("RCBD layouts put every variety once in every block", {
  f <- make_field(7)
  for (b in c("across", "down")) {
    d <- layout_rcbd(f, VARIETIES6, 4, 99, blocks = b)
    tab <- table(d$block, d$trt)
    expect_true(all(tab == 1), info = b)
  }
  across <- layout_rcbd(f, VARIETIES6, 4, 99, "across")
  expect_true(all(tapply(across$row, across$block, function(x) length(unique(x))) == 1))
  down <- layout_rcbd(f, VARIETIES6, 4, 99, "down")
  expect_true(all(tapply(down$row, down$block, function(x) length(unique(x))) == 4))
})

test_that("the lesson 3 worked example matches the published numbers", {
  d <- data.frame(trt = rep(c("A", "B", "C"), each = 4), block = rep(1:4, 3),
    yield = c(4.0, 4.6, 4.8, 5.5, 4.7, 4.6, 5.6, 5.5, 3.8, 4.4, 4.5, 5.0))
  a <- analyse_trial(d, "rcbd")
  expect_equal(a$ms_error, 0.0619, tolerance = 0.001)
  expect_equal(a$f, 7.39, tolerance = 0.01)
  expect_equal(a$p, 0.024, tolerance = 0.01)
  expect_equal(a$lsd, 0.43, tolerance = 0.01)
  expect_equal(a$cv, 5.2, tolerance = 0.02)
  expect_equal(names(a$means)[1], "B")
  c <- analyse_trial(d, "crd")
  expect_equal(c$ms_error, 0.299, tolerance = 0.002)
  expect_equal(c$lsd, 0.88, tolerance = 0.01)
  re <- relative_efficiency(a$ms_block, a$ms_error, 4, 3)
  expect_equal(re$re, 4.14, tolerance = 0.01)
})

test_that("power and replicates match the lesson 2 table", {
  pw <- vapply(4:7, function(r) power_rcbd(20, 12, r, 6), 0)
  expect_equal(round(100 * pw), c(60, 71, 79, 85))
  expect_identical(reps_needed(20, 12, 6), 7L)
  # power rises with replicates and with the difference
  expect_true(all(diff(vapply(2:10, function(r) power_rcbd(10, 12, r, 6), 0)) > 0))
  # agrees with stats::power.t.test when df match a two-sample test (large r)
  expect_equal(power_rcbd(1, 1, 30, 2), stats::power.t.test(n = 30, delta = 1, sd = 1)$power, tolerance = 0.01)
})

test_that("blocks across the slope beat blocks down the slope on average", {
  re <- vapply(1:30, function(i) {
    a <- lab3_trial(sprintf("BL-TEST-%04d", i), 1, "across")$re$re
    b <- lab3_trial(sprintf("BL-TEST-%04d", i), 1, "down")$re$re
    c(a, b) }, numeric(2))
  expect_gt(mean(re[1, ]), 1.5)
  expect_lt(mean(re[2, ]), mean(re[1, ]))
})

test_that("lab marking gives full marks for correct answers", {
  sc <- lab1_pick("BL-ABCD-EFGH", 1)
  expect_length(sc, 5)
  expect_equal(sum(vapply(sc, `[[`, "", "answer") == "sound"), 1)
  expect_equal(mark_lab1(sc, lapply(sc, `[[`, "answer"))$score, 5)
  x <- lab2_data("BL-ABCD-EFGH", 1)
  m <- mark_lab2(x, round(x$cv, 1), reps_needed(x$d_pct / 100 * x$mean, x$sd, 6))
  expect_equal(m$score, 3)
  expect_equal(mark_lab2(x, x$cv + 5, 99)$score, 0)
  t3 <- lab3_trial("BL-ABCD-EFGH", 1, "across"); a <- t3$analysis
  m3 <- mark_lab3(t3, round(a$lsd, 3), if (a$p < 0.05) "yes" else "no", names(a$means)[1], re_band(t3$re$re))
  expect_equal(m3$score, 5)
  t4 <- lab3_trial("BL-ABCD-EFGH", 1, "down")
  expect_false(mark_lab3(t4, 0, "no", "Z", "less")$points[["design"]])
})

test_that("each learner gets different lab data, and the same data on return", {
  a <- lab3_trial("BL-AAAA-AAAA", 1, "across")$data$yield
  expect_identical(a, lab3_trial("BL-AAAA-AAAA", 1, "across")$data$yield)
  expect_false(identical(a, lab3_trial("BL-BBBB-BBBB", 1, "across")$data$yield))
  expect_false(identical(a, lab3_trial("BL-AAAA-AAAA", 2, "across")$data$yield))
})
