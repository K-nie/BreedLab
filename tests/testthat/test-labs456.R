# Numbers quoted in lessons 4 to 6, and marking of labs 4 to 6.

test_that("lesson 4 worked example numbers are right", {
  ms <- 0.0619; r <- 4; df <- 6
  expect_equal(round(stats::qt(0.975, df) * sqrt(2 * ms / r), 2), 0.43)
  expect_equal(round(stats::qtukey(0.95, 3, df), 3), 4.339)
  expect_equal(round(stats::qtukey(0.95, 3, df) * sqrt(ms / r), 2), 0.54)
  L <- (4.725 + 5.100) / 2 - 4.425; se <- sqrt(ms * 1.5 / r)
  expect_equal(round(L, 2), 0.49)
  expect_equal(round(se, 3), 0.152)
  expect_equal(round(L / se, 2), 3.20)
  expect_equal(round(2 * stats::pt(-L / se, df), 3), 0.019)
  expect_equal(4.20 * sqrt(0.16 / 4), 0.84)
})

test_that("lesson 5 split-plot example numbers are right", {
  d <- expand.grid(V = c("V1", "V2", "V3"), N = c("N0", "N60"), B = c("1", "2", "3"))
  d$y <- c(3.6, 4.3, 4.5, 3.9, 4.5, 5.2, 3.0, 3.6, 3.8, 3.2, 4.1, 4.6, 3.3, 4.2, 4.3, 4.1, 4.6, 5.4)
  sp <- suppressWarnings(summary(stats::aov(y ~ B + N * V + Error(B:N), d)))
  m <- sp[[1]][[1]]; s <- sp[[2]][[1]]; rm <- trimws(rownames(m)); rs <- trimws(rownames(s))
  expect_equal(round(m[rm == "Residuals", "Mean Sq"], 4), 0.0539)
  expect_equal(round(s[rs == "Residuals", "Mean Sq"], 4), 0.0089)
  expect_equal(round(m[rm == "N", "F value"], 1), 25.8)
  expect_equal(round(m[rm == "N", "Pr(>F)"], 3), 0.037)
  expect_equal(round(s[rs == "N:V", "F value"], 1), 12.4)
  expect_equal(round(s[rs == "N:V", "Pr(>F)"], 3), 0.004)
  w <- summary(stats::aov(y ~ B + N * V, d))[[1]]; rw <- trimws(rownames(w))
  expect_equal(round(w[rw == "Residuals", "Mean Sq"], 4), 0.0179)
  expect_equal(round(w[rw == "N", "F value"], 1), 77.6)
  expect_equal(round(w[rw == "N:V", "Pr(>F)"], 3), 0.018)
  cm <- tapply(d$y, list(d$N, d$V), mean)
  expect_equal(round(as.vector(cm["N60", ] - cm["N0", ]), 2), c(0.43, 0.37, 0.87))
  expect_equal(round(mean(d$y[d$N == "N60"]) - mean(d$y[d$N == "N0"]), 2), 0.56)
  expect_equal(round(sqrt(2 * 0.0539 / 9), 3), 0.109)
  expect_equal(round(sqrt(2 * 0.0089 / 3), 3), 0.077)
})

test_that("lesson 6 augmented example numbers are right", {
  ck <- rbind(c(3.0, 3.4), c(3.6, 4.1), c(4.1, 4.6))
  beff <- rowMeans(ck) - mean(ck)
  expect_equal(round(beff, 2), c(-0.60, 0.05, 0.55))
  raw <- c(G1 = 3.9, G2 = 3.1, G3 = 3.6, G4 = 4.3, G5 = 4.6, G6 = 3.8, G7 = 4.4, G8 = 5.2)
  blk <- c(1, 1, 1, 2, 2, 2, 3, 3)
  adj <- raw - beff[blk]
  expect_equal(unname(round(adj, 2)), c(4.50, 3.70, 4.20, 4.25, 4.55, 3.75, 3.85, 4.65))
  expect_equal(names(sort(raw, decreasing = TRUE))[1:3], c("G8", "G5", "G7"))
  expect_equal(names(sort(adj, decreasing = TRUE))[1:3], c("G8", "G5", "G1"))
})

test_that("lab 4 marks correct answers in full and applies the protected LSD", {
  for (i in 1:12) {
    x <- lab4_trial(sprintf("BL-TEST-%04d", i), 1); a <- x$analysis
    m <- mark_lab4(x, if (a$p < 0.05) "yes" else "no", round(a$lsd, 3), x$above, round(x$hsd, 3), round(x$contrast, 3))
    expect_equal(m$score, 5)
    if (a$p >= 0.05) expect_length(x$above, 0)
    expect_gt(x$hsd, a$lsd)
  }
  ps <- vapply(1:40, function(i) lab4_trial(sprintf("BL-TEST-%04d", i), 1)$analysis$p, 0)
  expect_true(any(ps >= 0.05)); expect_true(any(ps < 0.05))
})

test_that("lab 5 tests nitrogen on error a and often shows the wrong-analysis trap", {
  x <- lab5_trial("BL-TEST-0001", 1)
  expect_equal(x$df_a, 6); expect_equal(x$df_b, 18); expect_equal(x$df_wrong, 24)
  expect_equal(mark_lab5(x, "a", round(x$f_n, 2), if (x$p_n < 0.05) "yes" else "no",
    if (x$p_nv < 0.05) "yes" else "no", x$most)$score, 5)
  expect_false(mark_lab5(x, "b", 0, "x", "x", "x")$points[["error"]])
  p <- t(vapply(1:30, function(i) { z <- lab5_trial(sprintf("BL-TEST-%04d", i), 1); c(z$p_n, z$p_wrong, z$ms_a, z$ms_b) }, numeric(4)))
  expect_true(any(p[, 1] >= 0.05 & p[, 2] < 0.05))
  expect_gt(mean(p[, 3] > p[, 4]), 0.9)
  # every main plot holds one nitrogen rate and all three varieties
  d <- x$data
  expect_true(all(tapply(d$N, list(d$block, d$main), function(v) length(unique(v))) == 1))
  expect_true(all(tapply(d$V, list(d$block, d$main), function(v) length(unique(v))) == 3))
})

test_that("lab 6 adjusts lines by check-based block effects", {
  x <- lab6_trial("BL-TEST-0001", 1); d <- x$data
  expect_equal(nrow(d), 35)
  expect_true(all(table(d$trt[d$trt %in% CHECKS3]) == 5))
  expect_equal(sum(!(d$trt %in% CHECKS3)), 20)
  expect_equal(sum(x$block_effect), 0, tolerance = 1e-9)
  expect_equal(x$df_error, 8)
  ln <- x$new[x$new$trt == x$ask_line, ]
  m <- mark_lab6(x, round(x$block_effect[[x$ask_block]], 3), round(ln$adjusted, 3), x$top3, 8,
    if (x$raw_best == x$adj_best) "yes" else "no")
  expect_equal(m$score, 5)
  changed <- vapply(1:30, function(i) { z <- lab6_trial(sprintf("BL-TEST-%04d", i), 1); z$raw_best != z$adj_best }, TRUE)
  expect_true(any(changed))
})

test_that("lessons 4 to 6 are ready and have labs", {
  for (id in c("L04", "L05", "L06")) {
    L <- load_lessons(LESSON_DIR)[[id]]
    expect_identical(L$status, "ready")
    expect_identical(L$lab, id)
    expect_length(L$quiz, 5)
    expect_true(all(vapply(L$quiz, function(q) q$answer == 1, TRUE)))
  }
})
