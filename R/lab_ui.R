# Lab pages and their server logic. The lesson page holds a uiOutput("lab_<id>"); everything inside
# is drawn here, from the learner's own seed and attempt number.

lab_container <- function(L) {
  if (!(L$id %in% LAB_IDS)) return(lab_placeholder(L))
  shiny::uiOutput(paste0("lab_", L$id))
}

lab_header <- function(title, attempt, id) {
  htmltools::div(class = "d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2",
    htmltools::h3(class = "h5 mb-0", title),
    htmltools::span(class = "small text-muted", sprintf("Your field, attempt %d ", attempt),
      shiny::actionButton(paste0("lab_new_", id), "New field", class = "btn-sm btn-outline-secondary ms-2")))
}

register_labs <- function(input, output, session, con, learner, tick) {
  att <- do.call(shiny::reactiveValues, stats::setNames(as.list(rep(1, length(LAB_IDS))), LAB_IDS))
  for (id in LAB_IDS) local({
    lid <- id
    shiny::observeEvent(input[[paste0("lab_new_", lid)]], { att[[lid]] <- att[[lid]] + 1 })
  })
  record <- function(id, score, total) { progress_add(con, learner(), id, "lab", score, total); tick(tick() + 1) }
  score_note <- function(score, total) bl_note(if (score / total >= 0.6) "good" else "warn",
    htmltools::strong(sprintf("Lab score: %d of %d.", as.integer(score), as.integer(total))),
    if (score / total < 0.6) " Read the feedback, then try again; \"New field\" gives you fresh data." else " Well done.")

  # ---- Lab 1 -------------------------------------------------------------------------------
  lab1 <- shiny::reactive({ shiny::req(learner()); lab1_pick(learner(), att$L01) })
  output$lab_L01 <- shiny::renderUI({
    sc <- lab1(); a <- att$L01
    htmltools::tagList(
      lab_header("Lab 1: spot the problem", a, "L01"),
      htmltools::p("Here are five trial plans. For each one, choose the main problem, or say that it is sound."),
      lapply(seq_along(sc), function(i) {
        s <- sc[[i]]
        htmltools::div(class = "bl-q",
          htmltools::p(htmltools::strong(sprintf("Plan %d. ", i)), s$text),
          if (!is.null(s$map)) shiny::plotOutput(sprintf("lab1_map_%d", i), height = "220px", width = "100%"),
          shiny::radioButtons(sprintf("lab1_q_%d", i), NULL, choices = stats::setNames(names(PROBLEMS), PROBLEMS), selected = character(0)),
          shiny::uiOutput(sprintf("lab1_fb_%d", i)))
      }),
      shiny::actionButton("lab1_check", "Mark my answers", class = "btn-primary"),
      shiny::uiOutput("lab1_score", class = "mt-3"))
  })
  for (i in 1:5) local({
    j <- i
    output[[sprintf("lab1_map_%d", j)]] <- shiny::renderPlot({
      sc <- lab1(); shiny::req(length(sc) >= j); s <- sc[[j]]; shiny::req(s$map); lab1_map(s$map, lab_seed(learner(), "L01map", j))
    }, res = 96)
  })
  shiny::observeEvent(input$lab1_check, {
    sc <- lab1(); given <- lapply(seq_along(sc), function(i) input[[sprintf("lab1_q_%d", i)]])
    m <- mark_lab1(sc, given); record("L01", m$score, m$total)
    for (i in seq_along(sc)) local({
      j <- i; ok <- m$correct[j]
      output[[sprintf("lab1_fb_%d", j)]] <- shiny::renderUI(bl_note(if (ok) "good" else "bad",
        htmltools::strong(if (ok) "Right. " else "Not quite. "), lab1_explain(sc[[j]])))
    })
    output$lab1_score <- shiny::renderUI(score_note(m$score, m$total))
  })

  # ---- Lab 2 -------------------------------------------------------------------------------
  lab2 <- shiny::reactive({ shiny::req(learner()); lab2_data(learner(), att$L02) })
  output$lab_L02 <- shiny::renderUI({
    x <- lab2(); a <- att$L02; d <- x$data
    htmltools::tagList(
      lab_header("Lab 2: how many replicates?", a, "L02"),
      htmltools::p(sprintf(paste("Last season a uniformity trial was grown at %s: one %s variety on 24 plots,",
        "all managed the same way. Here are the plot yields (%s)."), x$station$name, x$station$crop, x$station$unit)),
      shiny::plotOutput("lab2_map", height = "250px"),
      shiny::downloadButton("lab2_csv", "Download the yields (CSV)", class = "btn-sm btn-outline-secondary mb-3"),
      htmltools::div(class = "bl-q",
        htmltools::p(htmltools::strong("Step 1."), "Work out the coefficient of variation (CV) of these 24 yields,",
          "as a percentage: CV = 100 x standard deviation / mean. Use a calculator, a spreadsheet or R."),
        shiny::numericInput("lab2_cv", "CV (%)", value = NA, min = 0, max = 100, step = 0.1, width = "180px")),
      htmltools::div(class = "bl-q",
        htmltools::p(htmltools::strong("Step 2."), sprintf(paste("This season you will compare 6 varieties in a",
          "randomised complete block design. You want an 80%% chance of detecting a true difference of %d%% of the mean",
          "between two varieties, at the 5%% level. Take the standard deviation of the uniformity trial as your error",
          "SD. How many replicates do you need?"), x$d_pct)),
        htmltools::p(class = "small text-muted", "Hint: try values of r in the power formula of the lesson, starting at 2,",
          "and keep the smallest r that reaches 80% power."),
        shiny::numericInput("lab2_r", "Replicates (r)", value = NA, min = 2, max = 12, step = 1, width = "180px")),
      shiny::actionButton("lab2_check", "Mark my answers", class = "btn-primary"),
      shiny::uiOutput("lab2_fb", class = "mt-3"),
      shiny::uiOutput("lab2_curve_box"))
  })
  output$lab2_map <- shiny::renderPlot({
    d <- lab2()$data; d$trt <- formatC(d$yield, format = "f", digits = 2); plot_field(d, label_size = 3.6)
  }, res = 96)
  output$lab2_csv <- shiny::downloadHandler(filename = function() "uniformity_trial.csv",
    content = function(file) utils::write.csv(lab2()$data[, c("plot", "row", "col", "yield")], file, row.names = FALSE))
  shiny::observeEvent(input$lab2_check, {
    x <- lab2(); m <- mark_lab2(x, input$lab2_cv, input$lab2_r); record("L02", m$score, m$total)
    output$lab2_fb <- shiny::renderUI(htmltools::tagList(
      bl_note(if (m$cv_ok) "good" else "bad", htmltools::strong(if (m$cv_ok) "CV right. " else "CV not quite. "),
        sprintf("Mean %.2f, standard deviation %.3f, so CV = %.1f%%.", x$mean, x$sd, x$cv)),
      bl_note(c("bad", "warn", "good")[m$r_pts + 1],
        htmltools::strong(c("Replicates not right. ", "Close. ", "Replicates right. ")[m$r_pts + 1]),
        sprintf(paste("You want to detect %.2f %s (%d%% of the mean) with an error SD of %.3f.",
          "With 6 varieties, %d replicates is the smallest number that gives at least 80%% power (power %.0f%%)."),
          m$d, x$station$unit, x$d_pct, x$sd, m$r_true, 100 * power_rcbd(m$d, x$sd, m$r_true, x$t))),
      score_note(m$score, m$total)))
    output$lab2_curve_box <- shiny::renderUI(htmltools::tagList(
      htmltools::h4(class = "h6 mt-3", "Power for different numbers of replicates"),
      shiny::plotOutput("lab2_curve", height = "260px"),
      htmltools::p(class = "small text-muted", "Blocking usually makes the real error SD smaller than in a uniformity",
        "trial, because the slope is removed. This plan is therefore on the safe side.")))
    output$lab2_curve <- shiny::renderPlot({
      r <- 2:10; pw <- vapply(r, function(k) power_rcbd(m$d, x$sd, k, x$t), 0)
      ggplot2::ggplot(data.frame(r, pw), ggplot2::aes(r, 100 * pw)) +
        ggplot2::geom_hline(yintercept = 80, linetype = 2, colour = "#8A5A2B") +
        ggplot2::geom_line(colour = "#2F6B3B", linewidth = 1) + ggplot2::geom_point(colour = "#2F6B3B", size = 2.5) +
        ggplot2::scale_x_continuous(breaks = r) + ggplot2::labs(x = "Replicates", y = "Power (%)") +
        ggplot2::theme_minimal(base_size = 13)
    }, res = 96)
  })

  # ---- Lab 3 -------------------------------------------------------------------------------
  lab3_choice <- shiny::reactiveVal(NULL)
  shiny::observeEvent(att$L03, lab3_choice(NULL))
  lab3 <- shiny::reactive({ shiny::req(learner(), lab3_choice()); lab3_trial(learner(), att$L03, lab3_choice()) })
  output$lab_L03 <- shiny::renderUI({
    shiny::req(learner()); a <- att$L03
    s <- lab_seed(learner(), "L03", a); st <- STATIONS[[withr_seed(s, sample(1:3, 1))]]
    htmltools::tagList(
      lab_header("Lab 3: lay out, harvest and analyse a block design", a, "L03"),
      htmltools::p(sprintf(paste("You will compare six %s varieties (A to F) with four replicates at %s.",
        "The field has 4 rows of 6 plots and slopes down from row 1 to row 4. Here is the soil map from last",
        "season's uniformity trial: greener is better."), st$crop, st$name)),
      shiny::plotOutput("lab3_soil", height = "240px"),
      htmltools::div(class = "bl-q",
        shiny::radioButtons("lab3_blocks", "Step 1. How will you form the four blocks?",
          choices = c("Each block is one row of 6 plots, across the slope" = "across",
            "Each block is a strip of 6 plots running down the slope" = "down"), selected = character(0)),
        shiny::actionButton("lab3_plant", "Randomise and plant", class = "btn-primary btn-sm")),
      shiny::uiOutput("lab3_after"))
  })
  output$lab3_soil <- shiny::renderPlot({
    shiny::req(learner()); s <- lab_seed(learner(), "L03", att$L03); st <- withr_seed(s, sample(1:3, 1)); mu <- STATIONS[[st]]$mean
    f <- make_field(s, rows = 4, cols = 6, station = st, slope = mu * 0.22, patch_sd = mu * 0.04)
    f$trt <- ""; plot_field(f, show_soil = TRUE) + ggplot2::theme(legend.position = "none")
  }, res = 96)
  shiny::observeEvent(input$lab3_plant, {
    if (is.null(input$lab3_blocks)) { shiny::showNotification("Choose how to form the blocks first.", type = "warning"); return() }
    lab3_choice(input$lab3_blocks)
  })
  output$lab3_after <- shiny::renderUI({
    x <- lab3(); a <- x$analysis
    htmltools::tagList(
      htmltools::h4(class = "h6 mt-3", "Your field after randomisation and harvest"),
      shiny::plotOutput("lab3_map", height = "260px"),
      shiny::downloadButton("lab3_csv", "Download your data (CSV)", class = "btn-sm btn-outline-secondary mb-3"),
      htmltools::h4(class = "h6", "Analysis of variance (randomised complete block design)"),
      anova_html(a),
      htmltools::p(class = "small", sprintf("Variety means (%s): %s", x$station$unit,
        paste(sprintf("%s %.2f", names(a$means), a$means), collapse = ", "))),
      htmltools::div(class = "bl-q",
        htmltools::p(htmltools::strong("Step 2."), sprintf(paste("Work out the least significant difference (LSD) at",
          "5%%: LSD = t x sqrt(2 x error mean square / r). Here t = %.3f (for %d error degrees of freedom)."),
          x$t_value, a$df_error)),
        shiny::numericInput("lab3_lsd", "LSD", value = NA, step = 0.001, width = "180px"),
        shiny::radioButtons("lab3_sig", "Step 3. Do the varieties differ significantly at the 5% level?",
          choices = c("Yes" = "yes", "No" = "no"), selected = character(0), inline = TRUE),
        shiny::radioButtons("lab3_best", "Step 4. Which variety has the highest mean yield?",
          choices = VARIETIES6, selected = character(0), inline = TRUE),
        shiny::radioButtons("lab3_re", paste("Step 5. Compared with a completely randomised design on the same field,",
          "how efficient was your blocking? (Relative efficiency = [(r-1) x block MS + r(t-1) x error MS] / [(rt-1) x error MS])"),
          choices = c("Much more efficient (above 1.2)" = "more", "About the same (0.9 to 1.2)" = "same",
            "Less efficient (below 0.9)" = "less"), selected = character(0))),
      shiny::actionButton("lab3_check", "Mark my answers", class = "btn-primary"),
      shiny::uiOutput("lab3_fb", class = "mt-3"))
  })
  output$lab3_map <- shiny::renderPlot({
    x <- lab3(); d <- x$data
    p <- plot_field(d)
    cent <- stats::aggregate(cbind(col, row) ~ block, d, mean)
    p + ggplot2::geom_label(data = cent, ggplot2::aes(col, -row - 0.38, label = paste("Block", block)),
      size = 3, alpha = 0.8, label.size = 0)
  }, res = 96)
  output$lab3_csv <- shiny::downloadHandler(filename = function() "my_rcbd_trial.csv",
    content = function(file) utils::write.csv(lab3()$data[, c("plot", "row", "col", "block", "trt", "yield")], file, row.names = FALSE))
  shiny::observeEvent(input$lab3_check, {
    x <- lab3(); a <- x$analysis
    m <- mark_lab3(x, input$lab3_lsd, input$lab3_sig, input$lab3_best, input$lab3_re); record("L03", m$score, m$total)
    p <- m$points
    output$lab3_fb <- shiny::renderUI(htmltools::tagList(
      bl_note(if (p["design"]) "good" else "bad", htmltools::strong("Blocks. "),
        if (p["design"]) "Right: rows across the slope keep each block at one height, so the slope goes into the block effect."
        else "Strips down the slope hold both poor and good soil, so the slope stays in the error. Try a new field with blocks across the slope and compare the error mean square."),
      bl_note(if (p["lsd"]) "good" else "bad", htmltools::strong("LSD. "),
        sprintf("LSD = %.3f x sqrt(2 x %.4f / %d) = %.3f.", x$t_value, a$ms_error, a$r, a$lsd)),
      bl_note(if (p["sig"]) "good" else "bad", htmltools::strong("Significance. "),
        sprintf("F = %.2f with P %s, so the varieties %s at 5%%.", a$f, pv(a$p),
          if (a$p < 0.05) "do differ" else "do not differ significantly")),
      bl_note(if (p["best"]) "good" else "bad", htmltools::strong("Best variety. "),
        sprintf("%s has the highest mean (%.2f). Varieties within one LSD (%.3f) of it are not significantly different from it.",
          names(a$means)[1], a$means[1], a$lsd)),
      bl_note(if (p["re"]) "good" else "bad", htmltools::strong("Efficiency of blocking. "),
        sprintf("Relative efficiency = %.2f: a completely randomised design on this field would have needed about %.1f times as many replicates to be as precise.",
          x$re$re, x$re$re)),
      score_note(m$score, m$total)))
  })
  # ---- Lab 4 -------------------------------------------------------------------------------
  lab4 <- shiny::reactive({ shiny::req(learner()); lab4_trial(learner(), att$L04) })
  output$lab_L04 <- shiny::renderUI({
    x <- lab4(); a <- x$analysis
    htmltools::tagList(
      lab_header("Lab 4: which varieties beat the check?", att$L04, "L04"),
      htmltools::p(sprintf(paste("Five new %s varieties (A to E) were compared with the farmers' check (F) in a",
        "randomised complete block design with four blocks across the slope at %s. Your breeder's question, written",
        "in the protocol before planting, was: which new varieties yield more than the check?"), x$station$crop, x$station$name)),
      shiny::plotOutput("lab4_map", height = "240px"),
      shiny::downloadButton("lab4_csv", "Download your data (CSV)", class = "btn-sm btn-outline-secondary mb-3"),
      anova_html(a),
      htmltools::p(class = "small", sprintf("Variety means (%s): %s", x$station$unit,
        paste(sprintf("%s %.3f", names(x$means), x$means), collapse = ", "))),
      htmltools::div(class = "bl-q",
        shiny::radioButtons("lab4_sig", "Step 1. Is the F-test for varieties significant at 5%?",
          choices = c("Yes" = "yes", "No" = "no"), selected = character(0), inline = TRUE),
        htmltools::p(htmltools::strong("Step 2."), sprintf("Work out the LSD at 5%%. Here t = %.3f for %d error df.", x$t_value, a$df_error)),
        shiny::numericInput("lab4_lsd", "LSD", value = NA, step = 0.001, width = "180px"),
        shiny::checkboxGroupInput("lab4_above", paste("Step 3. Using the protected LSD, which new varieties yield",
          "significantly more than the check? Tick none if you should not separate the means."),
          choices = VARIETIES6[1:5], inline = TRUE),
        htmltools::p(htmltools::strong("Step 4."), sprintf(paste("A colleague asks which of all six varieties differ",
          "from each other. Work out Tukey's HSD at 5%%. The studentised range for 6 means and %d df is q = %.3f."),
          a$df_error, x$q)),
        shiny::numericInput("lab4_hsd", "Tukey HSD", value = NA, step = 0.001, width = "180px"),
        htmltools::p(htmltools::strong("Step 5."), paste("Planned contrast: by how much did the five new varieties,",
          "on average, out-yield the check? Use weights 1/5 for A to E and -1 for F.")),
        shiny::numericInput("lab4_contrast", sprintf("Contrast L (%s)", x$station$unit), value = NA, step = 0.001, width = "180px")),
      shiny::actionButton("lab4_check", "Mark my answers", class = "btn-primary"),
      shiny::uiOutput("lab4_fb", class = "mt-3"))
  })
  output$lab4_map <- shiny::renderPlot(plot_field(lab4()$data), res = 96)
  output$lab4_csv <- shiny::downloadHandler(filename = function() "my_variety_trial.csv",
    content = function(file) utils::write.csv(lab4()$data[, c("plot", "row", "col", "block", "trt", "yield")], file, row.names = FALSE))
  shiny::observeEvent(input$lab4_check, {
    x <- lab4(); a <- x$analysis
    m <- mark_lab4(x, input$lab4_sig, input$lab4_lsd, input$lab4_above, input$lab4_hsd, input$lab4_contrast)
    record("L04", m$score, m$total); p <- m$points; sig <- a$p < 0.05
    output$lab4_fb <- shiny::renderUI(htmltools::tagList(
      bl_note(if (p["sig"]) "good" else "bad", htmltools::strong("F-test. "),
        sprintf("F = %.2f, P %s: %s.", a$f, pv(a$p),
          if (sig) "the varieties differ, so going on to compare them is justified"
          else "no evidence that the varieties differ, so do not separate means")),
      bl_note(if (p["lsd"]) "good" else "bad", htmltools::strong("LSD. "),
        sprintf("LSD = %.3f x sqrt(2 x %.4f / %d) = %.3f.", x$t_value, a$ms_error, a$r, a$lsd)),
      bl_note(if (p["above"]) "good" else "bad", htmltools::strong("Better than the check. "),
        if (!sig) sprintf(paste("Because the F-test was not significant, the right answer is none.%s"),
          if (length(x$above_raw)) sprintf(" %s did exceed the check by more than the LSD, but with no overall evidence of differences that is likely to be chance.", paste(x$above_raw, collapse = ", ")) else "")
        else if (length(x$above)) sprintf("The check (F) yielded %.3f. %s exceed it by more than the LSD (%.3f).", x$means[["F"]], paste(x$above, collapse = ", "), a$lsd)
        else sprintf("The check (F) yielded %.3f. No new variety exceeds it by more than the LSD (%.3f).", x$means[["F"]], a$lsd)),
      bl_note(if (p["hsd"]) "good" else "bad", htmltools::strong("Tukey HSD. "),
        sprintf("HSD = %.3f x sqrt(%.4f / %d) = %.3f, larger than the LSD because it protects all 15 pairs at once.", x$q, a$ms_error, a$r, x$hsd)),
      bl_note(if (p["contrast"]) "good" else "bad", htmltools::strong("Contrast. "),
        sprintf(paste("L = mean(A to E) - F = %.3f %s; SE = sqrt(%.4f x 1.2 / %d) = %.3f; t = %.2f on %d df, P %s.",
          "In a thesis: \"On average, the new varieties yielded %.2f %s %s than the check (P %s).\""),
          x$contrast, x$station$unit, a$ms_error, a$r, x$se_contrast, x$contrast / x$se_contrast, a$df_error,
          pv(2 * stats::pt(-abs(x$contrast / x$se_contrast), a$df_error)),
          abs(x$contrast), x$station$unit, if (x$contrast >= 0) "more" else "less",
          pv(2 * stats::pt(-abs(x$contrast / x$se_contrast), a$df_error)))),
      score_note(m$score, m$total)))
  })

  # ---- Lab 5 -------------------------------------------------------------------------------
  lab5 <- shiny::reactive({ shiny::req(learner()); lab5_trial(learner(), att$L05) })
  output$lab_L05 <- shiny::renderUI({
    x <- lab5(); cm <- x$cell_means
    htmltools::tagList(
      lab_header("Lab 5: analyse a split-plot", att$L05, "L05"),
      htmltools::p(paste("At Nyankpala, three nitrogen rates (0, 45 and 90 kg N/ha) were spread by hand on main plots,",
        "and three maize varieties (V1 to V3) were randomised to subplots inside each main plot. There are four blocks,",
        "one per row across the slope. Each block holds three main plots of three subplots.")),
      shiny::plotOutput("lab5_map", height = "250px"),
      shiny::downloadButton("lab5_csv", "Download your data (CSV)", class = "btn-sm btn-outline-secondary mb-3"),
      htmltools::h4(class = "h6", "Mean yields (t/ha)"),
      htmltools::tags$table(class = "table table-sm w-auto",
        htmltools::tags$thead(htmltools::tags$tr(htmltools::tags$th(""), lapply(colnames(cm), htmltools::tags$th))),
        htmltools::tags$tbody(lapply(rownames(cm), function(r) htmltools::tags$tr(htmltools::tags$th(r),
          lapply(cm[r, ], function(v) htmltools::tags$td(sprintf("%.3f", v))))))),
      shiny::plotOutput("lab5_inter", height = "240px", width = "100%"),
      htmltools::h4(class = "h6", "Split-plot analysis of variance"),
      splitplot_html(x),
      htmltools::div(class = "bl-q",
        shiny::radioButtons("lab5_err", "Step 1. Which error term should nitrogen be tested against?", width = "100%",
          choices = c("Error a (between main plots)" = "a", "Error b (between subplots)" = "b"), selected = character(0)),
        shiny::numericInput("lab5_f", "Step 2. Work out F for nitrogen", value = NA, step = 0.01, width = "260px"),
        htmltools::p(class = "small text-muted", sprintf("Critical F at 5%%: F(2, %d) = %.2f; F(2, %d) = %.2f; F(2, %d) = %.2f.",
          x$df_a, x$f_crit, x$df_b, stats::qf(0.95, 2, x$df_b), x$df_wrong, x$f_crit_wrong)),
        shiny::radioButtons("lab5_sig", "Step 3. Is the nitrogen effect significant at 5%?",
          choices = c("Yes" = "yes", "No" = "no"), selected = character(0), inline = TRUE),
        shiny::radioButtons("lab5_inter_q", "Step 4. Is the nitrogen x variety interaction significant at 5%?",
          choices = c("Yes" = "yes", "No" = "no"), selected = character(0), inline = TRUE),
        shiny::radioButtons("lab5_most", "Step 5. Which variety gained most from 0 to 90 kg N/ha?",
          choices = VARIETIES3, selected = character(0), inline = TRUE)),
      shiny::actionButton("lab5_check", "Mark my answers", class = "btn-primary"),
      shiny::uiOutput("lab5_fb", class = "mt-3"))
  })
  output$lab5_map <- shiny::renderPlot({
    d <- lab5()$data; d$trt <- paste0(d$N, "\n", d$V)
    p <- plot_field(d, label_size = 3)
    mp <- stats::aggregate(col ~ block + main, d, function(v) c(min(v), max(v)))
    mp <- data.frame(block = mp$block, x0 = mp$col[, 1] - 0.5, x1 = mp$col[, 2] + 0.5)
    p + ggplot2::geom_rect(data = mp, ggplot2::aes(xmin = x0, xmax = x1, ymin = -block - 0.5, ymax = -block + 0.5),
      inherit.aes = FALSE, fill = NA, colour = "#1F2A24", linewidth = 0.9)
  }, res = 96)
  output$lab5_inter <- shiny::renderPlot({
    cm <- lab5()$cell_means
    df <- data.frame(N = factor(rep(rownames(cm), 3), rownames(cm)), V = rep(colnames(cm), each = 3), y = as.vector(cm))
    ggplot2::ggplot(df, ggplot2::aes(N, y, group = V, colour = V)) + ggplot2::geom_line(linewidth = 1) +
      ggplot2::geom_point(size = 2.5) + ggplot2::scale_colour_manual(values = c("#2F6B3B", "#8A5A2B", "#3D6E9C"), name = "Variety") +
      ggplot2::labs(x = "Nitrogen", y = "Yield (t/ha)", title = "Interaction plot") + ggplot2::theme_minimal(base_size = 13)
  }, res = 96)
  output$lab5_csv <- shiny::downloadHandler(filename = function() "my_split_plot.csv",
    content = function(file) { d <- lab5()$data; d$mainplot <- (d$block - 1) * 3 + d$main
      utils::write.csv(d[, c("plot", "row", "col", "block", "mainplot", "N", "V", "yield")], file, row.names = FALSE) })
  shiny::observeEvent(input$lab5_check, {
    x <- lab5(); m <- mark_lab5(x, input$lab5_err, input$lab5_f, input$lab5_sig, input$lab5_inter_q, input$lab5_most)
    record("L05", m$score, m$total); p <- m$points
    output$lab5_fb <- shiny::renderUI(htmltools::tagList(
      bl_note(if (p["error"]) "good" else "bad", htmltools::strong("Error term. "),
        "Nitrogen was applied to whole main plots, so main plots are its units and it is tested against error a."),
      bl_note(if (p["f"]) "good" else "bad", htmltools::strong("F for nitrogen. "),
        sprintf("F = %.4f / %.4f = %.2f on 2 and %d df.", x$ms_n, x$ms_a, x$f_n, x$df_a)),
      bl_note(if (p["sig"]) "good" else "bad", htmltools::strong("Significance. "),
        sprintf("Compare with F(2, %d) = %.2f: P %s, so nitrogen %s.%s", x$df_a, x$f_crit,
          pv(x$p_n), if (x$p_n < 0.05) "is significant" else "is not significant",
          sprintf(paste(" Had the trial been analysed as if every combination were randomised over plots, F would be %.1f",
            "on %d df (P %s): %s"), x$f_wrong, x$df_wrong, pv(x$p_wrong),
            if (x$p_n >= 0.05 && x$p_wrong < 0.05) "a false claim of a nitrogen effect." else "far more certain than the data justify."))),
      bl_note(if (p["inter"]) "good" else "bad", htmltools::strong("Interaction. "),
        sprintf("F = %.2f, P %s. %s", x$f_nv, pv(x$p_nv),
          if (x$p_nv < 0.05) "The response to nitrogen depends on the variety: report it variety by variety."
          else "The lines are close to parallel; the main effects tell the story.")),
      bl_note(if (p["most"]) "good" else "bad", htmltools::strong("Response. "),
        sprintf("Gain from N0 to N90: %s.", paste(sprintf("%s %.2f t/ha", names(x$response), x$response), collapse = ", "))),
      score_note(m$score, m$total)))
  })

  # ---- Lab 6 -------------------------------------------------------------------------------
  lab6 <- shiny::reactive({ shiny::req(learner()); lab6_trial(learner(), att$L06) })
  output$lab_L06 <- shiny::renderUI({
    x <- lab6(); d <- x$data
    htmltools::tagList(
      lab_header("Lab 6: select from an augmented nursery", att$L06, "L06"),
      htmltools::p(sprintf(paste("You have seed for one plot each of 20 new %s lines (G01 to G20). Three checks",
        "(K1 to K3) were sown in each of five blocks across a steep slope at %s. Your job is to pick three lines to",
        "promote."), x$station$crop, x$station$name)),
      shiny::plotOutput("lab6_map", height = "300px"),
      shiny::downloadButton("lab6_csv", "Download your data (CSV)", class = "btn-sm btn-outline-secondary mb-3"),
      htmltools::tags$table(class = "table table-sm w-auto",
        htmltools::tags$thead(htmltools::tags$tr(lapply(c("Block", "K1", "K2", "K3", "New lines"), htmltools::tags$th))),
        htmltools::tags$tbody(lapply(1:5, function(b) {
          db <- d[d$block == b, ]; ck <- stats::setNames(db$yield, db$trt)
          nl <- db[!(db$trt %in% CHECKS3), ]; nl <- nl[order(nl$trt), ]
          htmltools::tags$tr(htmltools::tags$td(b), lapply(CHECKS3, function(k) htmltools::tags$td(sprintf("%.2f", ck[[k]]))),
            htmltools::tags$td(paste(sprintf("%s %.2f", nl$trt, nl$yield), collapse = ", ")))
        }))),
      htmltools::div(class = "bl-q",
        shiny::numericInput("lab6_beff", sprintf("Step 1. What is the effect of block %d (mean of its checks minus the mean of all checks)?", x$ask_block),
          value = NA, step = 0.001, width = "100%"),
        shiny::numericInput("lab6_adj", sprintf("Step 2. What is the adjusted yield of %s?", x$ask_line), value = NA, step = 0.001, width = "100%"),
        shiny::checkboxGroupInput("lab6_top", "Step 3. Tick the three lines with the highest adjusted yields.",
          choices = sprintf("G%02d", 1:20), inline = TRUE),
        shiny::numericInput("lab6_df", "Step 4. How many degrees of freedom does the error have?", value = NA, step = 1, width = "100%"),
        shiny::radioButtons("lab6_same", "Step 5. Is the line with the highest raw yield also the best after adjustment?",
          choices = c("Yes" = "yes", "No" = "no"), selected = character(0), inline = TRUE)),
      shiny::actionButton("lab6_check", "Mark my answers", class = "btn-primary"),
      shiny::uiOutput("lab6_fb", class = "mt-3"))
  })
  output$lab6_map <- shiny::renderPlot({
    d <- lab6()$data; d$label <- paste0(d$trt, "\n", formatC(d$yield, format = "f", digits = 2))
    d$kind <- ifelse(d$trt %in% CHECKS3, "Check", "New line")
    rows <- max(d$row)
    ggplot2::ggplot(d, ggplot2::aes(col, -row)) +
      ggplot2::geom_tile(ggplot2::aes(fill = kind), colour = "white", linewidth = 1.2) +
      ggplot2::geom_text(ggplot2::aes(label = label), size = 3, fontface = "bold", colour = "#1F2A24", lineheight = 0.9) +
      ggplot2::scale_fill_manual(values = c(Check = "#F1E3C6", `New line` = "#DCEBD3"), name = NULL) +
      ggplot2::annotate("segment", x = 0.2, xend = 0.2, y = -0.7, yend = -rows - 0.3,
        arrow = grid::arrow(length = grid::unit(0.25, "cm")), colour = "#8A5A2B", linewidth = 0.9) +
      ggplot2::coord_equal() + ggplot2::theme_void(base_size = 13) + ggplot2::theme(legend.position = "bottom")
  }, res = 96)
  output$lab6_csv <- shiny::downloadHandler(filename = function() "my_augmented_nursery.csv",
    content = function(file) utils::write.csv(lab6()$data[, c("plot", "row", "col", "block", "trt", "yield")], file, row.names = FALSE))
  shiny::observeEvent(input$lab6_check, {
    x <- lab6(); m <- mark_lab6(x, input$lab6_beff, input$lab6_adj, input$lab6_top, input$lab6_df, input$lab6_same)
    record("L06", m$score, m$total); p <- m$points
    ln <- x$new[x$new$trt == x$ask_line, ]
    output$lab6_fb <- shiny::renderUI(htmltools::tagList(
      bl_note(if (p["block"]) "good" else "bad", htmltools::strong("Block effect. "),
        sprintf("Check means by block: %s; mean of all checks %.3f. Block %d effect = %.3f - %.3f = %+.3f.",
          paste(sprintf("%.3f", x$block_means), collapse = ", "), x$check_mean, x$ask_block,
          x$block_means[[x$ask_block]], x$check_mean, x$block_effect[[x$ask_block]])),
      bl_note(if (p["adjusted"]) "good" else "bad", htmltools::strong("Adjusted yield. "),
        sprintf("%s is in block %d (effect %+.3f): %.2f - (%+.3f) = %.3f.", ln$trt, ln$block, ln$effect, ln$yield, ln$effect, ln$adjusted)),
      bl_note(if (p["top"]) "good" else "bad", htmltools::strong("Top three. "),
        sprintf("After adjustment: %s.", paste(sprintf("%s %.2f", x$new$trt[1:3], x$new$adjusted[1:3]), collapse = ", "))),
      bl_note(if (p["df"]) "good" else "bad", htmltools::strong("Error df. "),
        sprintf("(checks - 1) x (blocks - 1) = 2 x 4 = %d. The new lines are not replicated, so they add nothing to the error.", x$df_error)),
      bl_note(if (p["same"]) "good" else "bad", htmltools::strong("Raw against adjusted. "),
        if (x$raw_best == x$adj_best) sprintf("%s is best both ways.", x$raw_best)
        else sprintf("%s had the highest raw yield, but %s is best after adjustment: block position mattered.", x$raw_best, x$adj_best)),
      score_note(m$score, m$total)))
  })

}

lab1_explain <- function(s) {
  switch(s$answer,
    confound = paste("The answer is confounding. The treatment changes together with something else",
      "(position on the slope or planting date), so their effects cannot be separated."),
    pseudo = paste("The answer is pseudo-replication. Each treatment was applied once; the quadrats or pots",
      "share that one application, so they are sub-samples, not replicates."),
    systematic = paste("The answer is: not randomised. A trend along the rows would favour the same variety in",
      "every block. Draw a new random order for each block."),
    downslope = paste("The answer is: blocks run down the slope. Each block then holds both poor and good soil,",
      "so blocking removes little error. Blocks should run across the slope."),
    sound = paste("The answer is: no problem. Treatments are replicated and randomised, and any blocks follow the field."))
}
