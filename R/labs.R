# Labs: each learner works on their own virtual field (seeded by learner code, lab and attempt),
# answers, and is marked on design, numbers and interpretation. Lab ids match lesson ids.

LAB_IDS <- c("L01", "L02", "L03")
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
