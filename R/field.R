# The virtual field: a grid of plots with a slope (a smooth trend down the field) and patches of
# better and worse soil, made from a learner-specific seed. Trials laid out on it get yields that
# depend on the treatment, the soil under the plot and plot-to-plot noise, so design choices have
# real consequences. All numbers are in t/ha unless stated.

STATIONS <- list(
  list(name = "Nyankpala (northern Ghana)", crop = "maize", mean = 4.2, unit = "t/ha"),
  list(name = "Manga (Upper East, Ghana)", crop = "sorghum", mean = 2.1, unit = "t/ha"),
  list(name = "Kpeve (Volta, Ghana)", crop = "cowpea", mean = 1.3, unit = "t/ha"),
  list(name = "Fumesua (Ashanti, Ghana)", crop = "cassava", mean = 22, unit = "t/ha fresh roots")
)

#' Seed for a learner, a lab and an attempt.
lab_seed <- function(code, lab, attempt = 1) {
  strtoi(substr(digest_hex(paste(code, lab, attempt, sep = "|")), 2, 8), 16L)
}

#' Smooth random surface on a rows x cols grid (moving average of noise), scaled to unit SD.
smooth_surface <- function(rows, cols, width = 2) {
  pad <- width
  z <- matrix(stats::rnorm((rows + 2 * pad) * (cols + 2 * pad)), rows + 2 * pad)
  out <- matrix(0, rows, cols)
  for (i in seq_len(rows)) for (j in seq_len(cols))
    out[i, j] <- mean(z[i:(i + 2 * pad), j:(j + 2 * pad)])
  s <- stats::sd(as.vector(out))
  if (!is.finite(s) || s == 0) out else (out - mean(out)) / s
}

#' Build a field. Row 1 is the top of the slope; yield potential rises down the slope.
#' `slope` is the total gain from top row to bottom row; `patch_sd` the SD of the patchy soil.
make_field <- function(seed, rows = 4, cols = 6, slope = 0.9, patch_sd = 0.25, station = 1) {
  withr_seed(seed, {
    trend <- if (rows > 1) slope * (seq_len(rows) - 1) / (rows - 1) - slope / 2 else 0
    patch <- smooth_surface(rows, cols) * patch_sd
    g <- expand.grid(col = seq_len(cols), row = seq_len(rows))
    g$soil <- trend[g$row] + patch[cbind(g$row, g$col)]
    g$plot <- seq_len(nrow(g))
    structure(g[, c("plot", "row", "col", "soil")], rows = rows, cols = cols, slope = slope,
      station = STATIONS[[station]])
  })
}

#' Completely randomised layout: treatments shuffled over all plots.
layout_crd <- function(field, trts, r, seed) {
  stopifnot(nrow(field) == length(trts) * r)
  withr_seed(seed, { field$trt <- sample(rep(trts, r)); field$block <- NA_integer_; field })
}

#' Randomised complete blocks. `blocks = "across"` makes each row (one height on the slope) a block.
#' `blocks = "down"` cuts the field into vertical strips that each run from the top of the slope to
#' the bottom, so every block holds both poor and good soil (the mistake lab 3 lets learners make).
layout_rcbd <- function(field, trts, r, seed, blocks = c("across", "down")) {
  blocks <- match.arg(blocks)
  rows <- attr(field, "rows"); cols <- attr(field, "cols"); t <- length(trts)
  if (blocks == "across") {
    stopifnot(cols == t, rows == r)
    field$block <- field$row
  } else {
    stopifnot(rows * cols == t * r, (cols * rows) %% r == 0)
    # Blocks are vertical strips: order plots by column, then by row, and cut into r groups of t.
    o <- order(field$col, field$row)
    field$block[o] <- rep(seq_len(r), each = t)
  }
  withr_seed(seed, {
    field$trt <- NA_character_
    for (b in seq_len(r)) { i <- which(field$block == b); field$trt[i] <- sample(trts) }
  })
  field
}

#' A systematic (not randomised) layout: same order in every row.
layout_systematic <- function(field, trts) {
  field$trt <- trts[(field$col - 1) %% length(trts) + 1]
  field$block <- field$row
  field
}

#' Harvest: yield = station mean + treatment effect + soil + noise.
harvest <- function(layout, effects, sigma = 0.3, seed) {
  st <- attr(layout, "station") %||% STATIONS[[1]]
  withr_seed(seed, {
    layout$yield <- round(st$mean + effects[layout$trt] + layout$soil + stats::rnorm(nrow(layout), 0, sigma), 2)
  })
  layout
}

#' Treatment effects for t varieties: one clearly better, one clearly worse, the rest near zero.
make_effects <- function(trts, seed, spread = 0.45) {
  withr_seed(seed, {
    e <- stats::rnorm(length(trts), 0, spread / 3)
    e[sample(length(e), 1)] <- spread
    e <- e - mean(e)
    stats::setNames(round(e, 3), trts)
  })
}

#' ANOVA for CRD or RCBD with the numbers a student needs to report.
analyse_trial <- function(d, design = c("rcbd", "crd")) {
  design <- match.arg(design)
  d$trt <- factor(d$trt); r <- length(unique(d$block[!is.na(d$block)])); t <- nlevels(d$trt)
  if (design == "rcbd") {
    d$block <- factor(d$block)
    fit <- stats::aov(yield ~ block + trt, data = d)
  } else {
    fit <- stats::aov(yield ~ trt, data = d); r <- nrow(d) / t
  }
  tab <- summary(fit)[[1]]
  rn <- trimws(rownames(tab))
  ms_e <- tab[rn == "Residuals", "Mean Sq"]; df_e <- tab[rn == "Residuals", "Df"]
  f_t <- tab[rn == "trt", "F value"]; p_t <- tab[rn == "trt", "Pr(>F)"]
  means <- sort(tapply(d$yield, d$trt, mean), decreasing = TRUE)
  lsd <- stats::qt(0.975, df_e) * sqrt(2 * ms_e / r)
  out <- list(design = design, table = tab, ms_error = ms_e, df_error = df_e, f = f_t, p = p_t,
    means = means, lsd = lsd, cv = 100 * sqrt(ms_e) / mean(d$yield), r = r, t = t)
  if (design == "rcbd") out$ms_block <- tab[rn == "block", "Mean Sq"]
  out
}

#' Relative efficiency of the RCBD compared with a CRD (Gomez and Gomez 1984, section 2.2.4),
#' including the small-sample adjustment for error degrees of freedom.
relative_efficiency <- function(ms_block, ms_error, r, t) {
  re <- ((r - 1) * ms_block + r * (t - 1) * ms_error) / ((r * t - 1) * ms_error)
  n1 <- (r - 1) * (t - 1); n2 <- t * (r - 1)
  k <- ((n1 + 1) * (n2 + 3)) / ((n1 + 3) * (n2 + 1))
  list(re = re, adjusted = re * k, k = k)
}

#' Power to detect a true difference d between two treatment means in an RCBD with t treatments
#' and r replicates, error SD sigma, two-sided 5% test.
power_rcbd <- function(d, sigma, r, t, alpha = 0.05) {
  df <- (t - 1) * (r - 1)
  ncp <- d / sqrt(2 * sigma^2 / r)
  q <- stats::qt(1 - alpha / 2, df)
  1 - stats::pt(q, df, ncp) + stats::pt(-q, df, ncp)
}

#' Smallest number of replicates (2 to 12) giving at least the target power.
reps_needed <- function(d, sigma, t, target = 0.8) {
  for (r in 2:12) if (power_rcbd(d, sigma, r, t) >= target) return(r)
  NA_integer_
}

#' Field map as a ggplot: plots coloured by treatment, slope arrow on the left.
plot_field <- function(d, show_soil = FALSE, title = NULL, label_size = 5) {
  rows <- max(d$row); d$label <- if (is.null(d$trt)) "" else d$trt
  p <- ggplot2::ggplot(d, ggplot2::aes(col, -row)) +
    (if (show_soil) ggplot2::geom_tile(ggplot2::aes(fill = soil), colour = "white", linewidth = 1.2)
     else ggplot2::geom_tile(ggplot2::aes(fill = label), colour = "white", linewidth = 1.2, show.legend = FALSE)) +
    ggplot2::geom_text(ggplot2::aes(label = label), size = label_size, fontface = "bold", colour = "#1F2A24") +
    ggplot2::annotate("segment", x = 0.2, xend = 0.2, y = -0.7, yend = -rows - 0.3,
      arrow = grid::arrow(length = grid::unit(0.25, "cm")), colour = "#8A5A2B", linewidth = 0.9) +
    ggplot2::annotate("text", x = 0.05, y = -(rows + 1) / 2, label = "downhill", angle = 90, colour = "#8A5A2B", size = 3.6) +
    ggplot2::coord_equal() + ggplot2::theme_void(base_size = 13) +
    ggplot2::theme(plot.title = ggplot2::element_text(face = "bold", size = 13, margin = ggplot2::margin(b = 6)))
  if (show_soil) p <- p + ggplot2::scale_fill_gradient(low = "#F1E3C6", high = "#5E9B4C", name = "Soil")
  else {
    n <- length(unique(d$label))
    pal <- if (n > 12) rep("#E6EFDF", n) else rep(c("#DCEBD3", "#F1E3C6", "#D8E5F0", "#F3D9CF", "#E7E0F2", "#F6EFC4"), 2)[seq_len(n)]
    p <- p + ggplot2::scale_fill_manual(values = pal)
  }
  if (!is.null(title)) p <- p + ggplot2::ggtitle(title)
  p
}
