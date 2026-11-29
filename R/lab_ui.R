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
  att <- shiny::reactiveValues(L01 = 1, L02 = 1, L03 = 1)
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
        sprintf("F = %.2f with P = %s, so the varieties %s at 5%%.", a$f, format.pval(a$p, digits = 3, eps = 0.001),
          if (a$p < 0.05) "do differ" else "do not differ significantly")),
      bl_note(if (p["best"]) "good" else "bad", htmltools::strong("Best variety. "),
        sprintf("%s has the highest mean (%.2f). Varieties within one LSD (%.3f) of it are not significantly different from it.",
          names(a$means)[1], a$means[1], a$lsd)),
      bl_note(if (p["re"]) "good" else "bad", htmltools::strong("Efficiency of blocking. "),
        sprintf("Relative efficiency = %.2f: a completely randomised design on this field would have needed about %.1f times as many replicates to be as precise.",
          x$re$re, x$re$re)),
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
