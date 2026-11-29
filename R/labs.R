# Labs: each learner works on their own virtual field (seeded by learner code, lab and attempt),
# answers, and is marked on design, numbers and interpretation. Lab ids match lesson ids.

LAB_IDS <- c("L01", "L02", "L03", "L04", "L05", "L06")
VARIETIES6 <- c("A", "B", "C", "D", "E", "F")

# ---------------------------------------------------------------------------------------------
# Lab 1: spot the problem in five trial plans.

PROBLEMS <- c(
  confound = "Confounding: the treatment follows the slope or another cause",
  pseudo = "Pseudo-replication: sub-samples treated as replicates",
  systematic = "Not randomised: the same order is repeated",
  downslope = "Blocks run down the slope instead of across it",
  sound = "No problem: this is a sound plan")

lab1_scenarios <- function() list(
  list(id = "s1", answer = "confound", map = "confound",
    text = "Two maize varieties are compared on a field that slopes gently down to a stream. Variety A is sown on the four upper plots and variety B on the four lower plots."),
  list(id = "s2", answer = "pseudo", map = NULL,
    text = "Three nitrogen rates are each applied to one large plot. Four quadrats are harvested from each plot and the analysis uses the quadrats as four replicates."),
  list(id = "s3", answer = "systematic", map = "systematic",
    text = "Six sorghum varieties are sown in four blocks across the slope. To keep the field book simple, every block has the varieties in the order A B C D E F."),
  list(id = "s4", answer = "downslope", map = "downslope",
    text = "Six cowpea varieties are tested in four blocks. The blocks are long strips that run from the top of the slope to the bottom, and varieties are randomised within each block."),
  list(id = "s5", answer = "sound", map = "sound",
    text = "Six maize varieties are sown in four blocks. Each block is one row of plots across the slope, and a fresh random order is drawn for every block."),
  list(id = "s6", answer = "confound", map = NULL,
    text = "A new cassava variety is planted in the first week of the rains and the old variety three weeks later, because cuttings of the old variety arrived late. Root yields are compared."),
  list(id = "s7", answer = "pseudo", map = NULL,
    text = "Two growth chambers are set at 25 and 32 degrees C. Twenty pots of cowpea go in each chamber, and the temperature effect is tested with the pots as 20 replicates."),
  list(id = "s8", answer = "sound", map = NULL,
    text = "Four fertiliser rates are tested on a flat, uniform irrigated field that has been cropped evenly for years. Each rate goes on five plots chosen completely at random.")
)

lab1_pick <- function(code, attempt) {
  sc <- lab1_scenarios()
  withr_seed(lab_seed(code, "L01", attempt), {
    keep <- c(sample(which(vapply(sc, `[[`, "", "answer") == "sound"), 1),
      sample(which(vapply(sc, `[[`, "", "answer") != "sound"), 4))
    sc[sample(keep)]
  })
}

lab1_map <- function(kind, seed) {
  f <- make_field(seed, rows = 4, cols = 6)
  d <- switch(kind,
    confound = { f2 <- make_field(seed, rows = 2, cols = 4); f2$trt <- ifelse(f2$row == 1, "A", "B"); f2 },
    systematic = layout_systematic(f, VARIETIES6),
    downslope = layout_rcbd(f, VARIETIES6, 4, seed, blocks = "down"),
    sound = layout_rcbd(f, VARIETIES6, 4, seed, blocks = "across"))
  p <- plot_field(d)
  if (kind == "downslope") {
    cent <- stats::aggregate(cbind(col, row) ~ block, d, mean)
    p <- p + ggplot2::geom_label(data = cent, ggplot2::aes(col, -row, label = paste("Block", block)),
      size = 3.2, alpha = 0.75, label.size = 0)
  }
  p
}

mark_lab1 <- function(scen, given) {
  right <- vapply(seq_along(scen), function(i) identical(given[[i]], scen[[i]]$answer), logical(1))
  list(correct = right, score = sum(right), total = length(scen))
}

# ---------------------------------------------------------------------------------------------
# Lab 2: from a uniformity trial to the number of replicates.

lab2_data <- function(code, attempt) {
  s <- lab_seed(code, "L02", attempt)
  st <- withr_seed(s, sample(1:3, 1))
  f <- make_field(s, rows = 4, cols = 6, station = st,
    slope = STATIONS[[st]]$mean * 0.12, patch_sd = STATIONS[[st]]$mean * 0.04)
  f$trt <- "check"
  h <- harvest(f, c(check = 0), sigma = STATIONS[[st]]$mean * 0.06, seed = s + 1)
  m <- mean(h$yield); sdv <- stats::sd(h$yield)
  list(data = h, station = STATIONS[[st]], mean = m, sd = sdv, cv = 100 * sdv / m,
    d_pct = withr_seed(s + 2, sample(c(15, 20), 1)), t = 6)
}

mark_lab2 <- function(x, cv_given, r_given) {
  d <- x$d_pct / 100 * x$mean
  r_true <- reps_needed(d, x$sd, x$t)
  cv_ok <- isTRUE(abs(cv_given - x$cv) <= 0.5)
  r_pts <- if (isTRUE(r_given == r_true)) 2 else if (isTRUE(abs(r_given - r_true) == 1)) 1 else 0
  list(cv_ok = cv_ok, r_true = r_true, r_pts = r_pts, score = cv_ok + r_pts, total = 3, d = d)
}

# ---------------------------------------------------------------------------------------------
# Lab 3: lay out an RCBD, harvest, read the analysis.

lab3_trial <- function(code, attempt, blocks) {
  s <- lab_seed(code, "L03", attempt)
  st <- withr_seed(s, sample(1:3, 1))
  mu <- STATIONS[[st]]$mean
  f <- make_field(s, rows = 4, cols = 6, station = st, slope = mu * 0.22, patch_sd = mu * 0.04)
  lay <- layout_rcbd(f, VARIETIES6, 4, s + 3, blocks = blocks)
  eff <- make_effects(VARIETIES6, s + 4, spread = mu * 0.14)
  h <- harvest(lay, eff, sigma = mu * 0.05, seed = s + 5)
  a <- analyse_trial(h, "rcbd")
  re <- relative_efficiency(a$ms_block, a$ms_error, a$r, a$t)
  list(data = h, station = STATIONS[[st]], effects = eff, analysis = a, re = re, blocks = blocks,
    t_value = stats::qt(0.975, a$df_error))
}

re_band <- function(re) if (re > 1.2) "more" else if (re >= 0.9) "same" else "less"

mark_lab3 <- function(x, lsd_given, sig_given, best_given, re_given) {
  a <- x$analysis
  pts <- c(
    design = identical(x$blocks, "across"),
    lsd = isTRUE(abs(lsd_given - a$lsd) <= 0.02 * a$lsd + 0.005),
    sig = identical(sig_given, if (a$p < 0.05) "yes" else "no"),
    best = identical(best_given, names(a$means)[1]),
    re = identical(re_given, re_band(x$re$re)))
  list(points = pts, score = sum(pts), total = length(pts))
}

#' ANOVA table as an HTML table (no code shown to learners).
anova_html <- function(a) {
  tab <- a$table; rn <- trimws(rownames(tab))
  lab <- c(block = "Blocks", trt = "Varieties", Residuals = "Error")[rn]
  fmt <- function(x, d) ifelse(is.na(x), "", formatC(x, format = "f", digits = d))
  htmltools::tags$table(class = "table table-sm w-auto",
    htmltools::tags$thead(htmltools::tags$tr(lapply(c("Source", "df", "Sum of squares", "Mean square", "F", "P"), htmltools::tags$th))),
    htmltools::tags$tbody(lapply(seq_len(nrow(tab)), function(i) htmltools::tags$tr(
      htmltools::tags$td(lab[i]), htmltools::tags$td(tab[i, "Df"]),
      htmltools::tags$td(fmt(tab[i, "Sum Sq"], 3)), htmltools::tags$td(fmt(tab[i, "Mean Sq"], 4)),
      htmltools::tags$td(fmt(tab[i, "F value"], 2)),
      htmltools::tags$td(ifelse(is.na(tab[i, "Pr(>F)"]), "", format.pval(tab[i, "Pr(>F)"], digits = 3, eps = 0.001)))))))
}

# ---------------------------------------------------------------------------------------------
# Lab 4: compare means after the analysis: protected LSD against the check, Tukey, a contrast.
# Variety F is the farmers' check. About one field in three has small true differences, so the
# F-test is often not significant and the right answer is not to separate means at all.

lab4_trial <- function(code, attempt) {
  s <- lab_seed(code, "L04", attempt)
  st <- withr_seed(s, sample(1:3, 1)); small <- withr_seed(s + 1, stats::runif(1) < 0.33)
  mu <- STATIONS[[st]]$mean
  f <- make_field(s, rows = 4, cols = 6, station = st, slope = mu * 0.22, patch_sd = mu * 0.04)
  lay <- layout_rcbd(f, VARIETIES6, 4, s + 3, blocks = "across")
  eff <- make_effects(VARIETIES6, s + 4, spread = mu * if (small) 0.03 else 0.15)
  h <- harvest(lay, eff, sigma = mu * 0.05, seed = s + 5)
  a <- analyse_trial(h, "rcbd")
  q <- stats::qtukey(0.95, a$t, a$df_error)
  hsd <- q * sqrt(a$ms_error / a$r)
  m <- a$means[VARIETIES6]
  contrast <- mean(m[1:5]) - m[["F"]]
  se_c <- sqrt(a$ms_error * (5 * (1 / 5)^2 + 1) / a$r)
  above <- names(m)[1:5][m[1:5] - m[["F"]] > a$lsd]
  list(data = h, station = STATIONS[[st]], analysis = a, means = m, t_value = stats::qt(0.975, a$df_error),
    q = q, hsd = hsd, contrast = contrast, se_contrast = se_c,
    above = if (a$p < 0.05) above else character(0), above_raw = above)
}

near <- function(given, true, rel = 0.02, abs = 0.005) isTRUE(abs(given - true) <= rel * abs(true) + abs)

mark_lab4 <- function(x, sig_given, lsd_given, above_given, hsd_given, contrast_given) {
  a <- x$analysis
  pts <- c(
    sig = identical(sig_given, if (a$p < 0.05) "yes" else "no"),
    lsd = near(lsd_given, a$lsd),
    above = setequal(above_given %||% character(0), x$above),
    hsd = near(hsd_given, x$hsd),
    contrast = near(contrast_given, x$contrast, rel = 0.02, abs = 0.01))
  list(points = pts, score = sum(pts), total = length(pts))
}

# ---------------------------------------------------------------------------------------------
# Lab 5: a split-plot. Nitrogen (3 rates) on main plots, varieties (3) on subplots, 4 blocks
# across the slope. Each block is one row of 9 plots: three main plots of three subplots.

N_RATES <- c("N0", "N45", "N90")
VARIETIES3 <- c("V1", "V2", "V3")

lab5_trial <- function(code, attempt) {
  s <- lab_seed(code, "L05", attempt)
  mu <- STATIONS[[1]]$mean
  f <- make_field(s, rows = 4, cols = 9, station = 1, slope = mu * 0.2, patch_sd = mu * 0.04)
  withr_seed(s + 1, {
    f$block <- f$row; f$main <- (f$col - 1) %/% 3 + 1
    f$N <- NA_character_; f$V <- NA_character_
    for (b in 1:4) {
      nord <- sample(N_RATES)
      for (m in 1:3) { i <- which(f$block == b & f$main == m); f$N[i] <- nord[m]; f$V[i] <- sample(VARIETIES3) }
    }
    gain <- mu * stats::runif(1, 0.04, 0.12)
    ve <- stats::setNames(c(0, stats::runif(2, 0.03, 0.12)) * mu, sample(VARIETIES3))[VARIETIES3]
    inter <- withr_seed(s + 2, stats::runif(1) < 0.6)
    resp <- stats::setNames(rep(1, 3), VARIETIES3)
    if (inter) resp[sample(VARIETIES3, 1)] <- stats::runif(1, 1.8, 2.4)
    mp_err <- stats::rnorm(12, 0, mu * 0.065)
  })
  nlev <- match(f$N, N_RATES) - 1
  f$trt <- paste(f$N, f$V)
  withr_seed(s + 3, {
    f$yield <- round(mu + nlev * gain * resp[f$V] + ve[f$V] + f$soil + mp_err[(f$block - 1) * 3 + f$main] +
      stats::rnorm(nrow(f), 0, mu * 0.03), 2)
  })
  d <- f; d$block <- factor(d$block); d$N <- factor(d$N, N_RATES); d$V <- factor(d$V, VARIETIES3)
  sp <- suppressWarnings(summary(stats::aov(yield ~ block + N * V + Error(block:N), data = d)))
  main <- sp[[1]][[1]]; sub <- sp[[2]][[1]]
  rn_m <- trimws(rownames(main)); rn_s <- trimws(rownames(sub))
  ms_a <- main[rn_m == "Residuals", "Mean Sq"]; df_a <- main[rn_m == "Residuals", "Df"]
  ms_b <- sub[rn_s == "Residuals", "Mean Sq"]; df_b <- sub[rn_s == "Residuals", "Df"]
  ms_n <- main[rn_m == "N", "Mean Sq"]
  wrong <- summary(stats::aov(yield ~ block + N * V, data = d))[[1]]; rn_w <- trimws(rownames(wrong))
  cellm <- tapply(d$yield, list(d$N, d$V), mean)
  response <- cellm["N90", ] - cellm["N0", ]
  list(data = f, main = main, sub = sub, ms_a = ms_a, df_a = df_a, ms_b = ms_b, df_b = df_b,
    ms_n = ms_n, f_n = ms_n / ms_a, p_n = stats::pf(ms_n / ms_a, 2, df_a, lower.tail = FALSE),
    p_nv = sub[rn_s == "N:V", "Pr(>F)"], f_nv = sub[rn_s == "N:V", "F value"],
    f_crit = stats::qf(0.95, 2, df_a), f_crit_wrong = stats::qf(0.95, 2, wrong[rn_w == "Residuals", "Df"]),
    df_wrong = wrong[rn_w == "Residuals", "Df"], f_wrong = wrong[rn_w == "N", "F value"],
    p_wrong = wrong[rn_w == "N", "Pr(>F)"], cell_means = cellm, response = response,
    most = names(which.max(response)))
}

mark_lab5 <- function(x, err_given, f_given, sig_given, inter_given, most_given) {
  pts <- c(
    error = identical(err_given, "a"),
    f = near(f_given, x$f_n, rel = 0.03, abs = 0.02),
    sig = identical(sig_given, if (x$p_n < 0.05) "yes" else "no"),
    inter = identical(inter_given, if (x$p_nv < 0.05) "yes" else "no"),
    most = identical(most_given, x$most))
  list(points = pts, score = sum(pts), total = length(pts))
}

#' Split-plot ANOVA as HTML. The F and P for nitrogen are left blank for the learner to work out.
splitplot_html <- function(x, hide_n = TRUE) {
  fmt <- function(v, d) ifelse(is.na(v), "", formatC(v, format = "f", digits = d))
  pf <- function(v) ifelse(is.na(v), "", format.pval(v, digits = 3, eps = 0.001))
  row <- function(stratum, src, tab, key, hide = FALSE) {
    rn <- trimws(rownames(tab)); i <- which(rn == key)
    htmltools::tags$tr(htmltools::tags$td(stratum), htmltools::tags$td(src), htmltools::tags$td(tab[i, "Df"]),
      htmltools::tags$td(fmt(tab[i, "Sum Sq"], 3)), htmltools::tags$td(fmt(tab[i, "Mean Sq"], 4)),
      htmltools::tags$td(if (hide) "?" else fmt(tab[i, "F value"], 2)),
      htmltools::tags$td(if (hide) "?" else pf(tab[i, "Pr(>F)"])))
  }
  htmltools::tags$table(class = "table table-sm w-auto",
    htmltools::tags$thead(htmltools::tags$tr(lapply(c("Stratum", "Source", "df", "Sum of squares", "Mean square", "F", "P"), htmltools::tags$th))),
    htmltools::tags$tbody(
      row("Main plots", "Blocks", x$main, "block", hide = TRUE),
      row("", "Nitrogen", x$main, "N", hide = hide_n),
      row("", "Error a", x$main, "Residuals"),
      row("Subplots", "Varieties", x$sub, "V"),
      row("", "Nitrogen x variety", x$sub, "N:V"),
      row("", "Error b", x$sub, "Residuals")))
}

# ---------------------------------------------------------------------------------------------
# Lab 6: an augmented nursery. 20 new lines with one plot each, 3 checks repeated in 5 blocks
# across a strong slope. Each block is one row of 7 plots.

CHECKS3 <- c("K1", "K2", "K3")

lab6_trial <- function(code, attempt) {
  s <- lab_seed(code, "L06", attempt)
  st <- withr_seed(s, sample(1:3, 1)); mu <- STATIONS[[st]]$mean
  lines <- sprintf("G%02d", 1:20)
  f <- make_field(s, rows = 5, cols = 7, station = st, slope = mu * 0.3, patch_sd = mu * 0.03)
  withr_seed(s + 1, {
    f$block <- f$row
    pool <- sample(lines); f$trt <- NA_character_
    for (b in 1:5) { i <- which(f$block == b); f$trt[i] <- sample(c(CHECKS3, pool[(b - 1) * 4 + 1:4])) }
    g <- stats::setNames(c(stats::rnorm(20, 0, mu * 0.08), c(-0.02, 0, 0.03) * mu), c(lines, CHECKS3))
  })
  h <- harvest(f, g, sigma = mu * 0.03, seed = s + 2)
  ck <- h[h$trt %in% CHECKS3, ]
  bm <- tapply(ck$yield, ck$block, mean); beff <- bm - mean(ck$yield)
  new <- h[!(h$trt %in% CHECKS3), ]
  new$effect <- beff[as.character(new$block)]
  new$adjusted <- new$yield - new$effect
  new <- new[order(-new$adjusted), ]
  ask_block <- withr_seed(s + 3, sample(1:5, 1))
  far <- as.integer(names(beff)[order(-abs(beff))][1:2])
  ask_line <- withr_seed(s + 4, sample(new$trt[new$block %in% far], 1))
  list(data = h, station = STATIONS[[st]], block_means = bm, check_mean = mean(ck$yield), block_effect = beff,
    new = new, top3 = new$trt[1:3], raw_best = new$trt[which.max(new$yield)], adj_best = new$trt[1],
    ask_block = ask_block, ask_line = ask_line, df_error = (length(CHECKS3) - 1) * (5 - 1))
}

mark_lab6 <- function(x, beff_given, adj_given, top_given, df_given, same_given) {
  line <- x$new[x$new$trt == x$ask_line, ]
  pts <- c(
    block = near(beff_given, x$block_effect[[x$ask_block]], rel = 0.02, abs = 0.01),
    adjusted = near(adj_given, line$adjusted, rel = 0.01, abs = 0.01),
    top = setequal(top_given %||% character(0), x$top3),
    df = isTRUE(df_given == x$df_error),
    same = identical(same_given, if (x$raw_best == x$adj_best) "yes" else "no"))
  list(points = pts, score = sum(pts), total = length(pts))
}

#' A P value written for a sentence: "= 0.037" or "< 0.001".
pv <- function(p) if (is.na(p)) "= NA" else if (p < 0.001) "< 0.001" else paste("=", formatC(signif(p, 2), format = "fg", digits = 2))
