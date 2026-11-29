# Page builders: the course home, one lesson, the quiz, and the About page.

#' One lesson tile on the course home.
lesson_tile <- function(L, row = NULL) {
  ready <- identical(L$status, "ready")
  pct <- if (!is.null(row) && !is.na(row$quiz)) row$quiz else 0
  done <- !is.null(row) && lesson_done(row, has_lab = L$id %in% LAB_IDS)
  pill <- if (!ready) htmltools::span(class = "bl-pill bl-pill-coming", "Coming soon")
    else if (done) htmltools::span(class = "bl-pill bl-pill-done", "Done")
    else if (!is.null(row) && isTRUE(row$read)) htmltools::span(class = "bl-pill", "Started")
    else htmltools::span(class = "bl-pill", "Ready")
  htmltools::div(class = paste("bl-lesson", if (!ready) "bl-coming"),
    htmltools::div(class = "bl-num", sprintf("Lesson %d", as.integer(L$number))),
    htmltools::h3(L$title),
    htmltools::p(L$summary),
    if (ready) htmltools::div(class = "bl-bar", title = sprintf("Best quiz score %d%%", pct),
      htmltools::div(style = sprintf("width:%d%%", pct))),
    htmltools::div(class = "bl-meta",
      htmltools::span(sprintf("About %s hours", format(round(L$minutes / 60, 1), nsmall = 1))), pill),
    if (ready) shiny::actionButton(paste0("open_", L$id), "Open lesson", class = "btn-sm btn-primary mt-1"))
}

home_page <- function(lessons, summary, code) {
  ready <- Filter(function(L) identical(L$status, "ready"), lessons)
  n_done <- if (is.null(summary)) 0 else sum(vapply(seq_len(nrow(summary)), function(i) lesson_done(summary[i, ], has_lab = summary$lesson[i] %in% LAB_IDS), logical(1)))
  htmltools::tagList(
    htmltools::div(class = "bl-hero",
      htmltools::h1(COURSE$title),
      htmltools::p(COURSE$blurb)),
    bslib::layout_columns(col_widths = c(8, 4),
      htmltools::div(
        htmltools::h2(class = "h5 mb-3", sprintf("Lessons (%d of %d open now)", length(ready), length(lessons))),
        htmltools::div(class = "bl-lessons", lapply(lessons, function(L)
          lesson_tile(L, if (is.null(summary)) NULL else summary[summary$lesson == L$id, ])))),
      htmltools::div(
        bl_card("Your progress", icon_name = "seedling",
          htmltools::p(sprintf("%d of %d lessons done.", n_done, length(lessons))),
          htmltools::p(class = "small mb-1", "Your learner code:"),
          htmltools::p(htmltools::span(class = "bl-code", code %||% "...")),
          htmltools::p(class = "small text-muted",
            "Write this code down. Type it on another phone or computer to carry on where you left off.",
            "No name, email or password is needed."),
          shiny::textInput("other_code", NULL, placeholder = "Have a code already? Type it here"),
          shiny::actionButton("use_code", "Use this code", class = "btn-sm btn-outline-primary")),
        bl_card("How each lesson works", icon_name = "list-check",
          htmltools::tags$ol(class = "small mb-0",
            htmltools::tags$li("Read the short lesson and the worked example."),
            htmltools::tags$li("Answer the quiz. You see why each answer is right or wrong."),
            htmltools::tags$li("Do the lab on your own virtual field. The lab marks your design, your numbers and your interpretation."),
            htmltools::tags$li("Try the exercises; answers are hidden until you ask.")))))
  )
}

#' The reading part of a lesson, one tab per section, then quiz, exercises and lab.
lesson_page <- function(L, code) {
  secs <- lapply(L$sections, function(s) bslib::nav_panel(s$title, htmltools::div(class = "bl-reading pt-3", md(s$body))))
  quiz_tab <- bslib::nav_panel(htmltools::tagList(shiny::icon("circle-question"), " Quiz"), value = "quiz",
    htmltools::div(class = "bl-quiz pt-3", quiz_ui(L, code)))
  ex_tab <- if (length(L$exercises)) bslib::nav_panel("Exercises", value = "exercises", htmltools::div(class = "bl-ex pt-3 bl-reading",
    htmltools::tags$ol(lapply(L$exercises, function(e) htmltools::tags$li(class = "mb-3", md(e$q),
      htmltools::tags$details(htmltools::tags$summary("Show answer"), htmltools::div(md(e$a))))))))
  lab_tab <- bslib::nav_panel(htmltools::tagList(shiny::icon("flask"), " Lab"), value = "lab",
    htmltools::div(class = "pt-3", lab_container(L)))
  htmltools::tagList(
    htmltools::div(class = "d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2",
      shiny::actionLink("back_home", htmltools::tagList(shiny::icon("arrow-left"), " All lessons")),
      htmltools::span(class = "text-muted small", sprintf("Lesson %d of 10 | about %s hours", as.integer(L$number),
        format(round(L$minutes / 60, 1), nsmall = 1)))),
    htmltools::h2(L$title),
    if (length(L$goals)) bl_note("info", htmltools::strong("By the end you can:"),
      htmltools::tags$ul(class = "bl-goals mb-0", lapply(L$goals, htmltools::tags$li))),
    do.call(bslib::navset_underline, c(list(id = "lesson_tabs"), secs, list(quiz_tab, lab_tab), Filter(Negate(is.null), list(ex_tab)))))
}

lab_placeholder <- function(L) {
  bl_note("warn", htmltools::strong("The lab for this lesson opens in the next version."),
    htmltools::p(class = "mb-0", "You will lay out the trial on your own virtual field, get your own data, and be marked on your design, your analysis and what you conclude."))
}

#' Quiz questions with choices in a learner-specific order.
quiz_ui <- function(L, code) {
  htmltools::tagList(
    lapply(seq_along(L$quiz), function(i) {
      q <- L$quiz[[i]]
      ord <- choice_order(length(q$choices), paste(code, L$id, i))
      ch <- stats::setNames(as.character(ord), unlist(q$choices)[ord])
      htmltools::div(class = "bl-q",
        shiny::radioButtons(sprintf("quiz_%s_%d", L$id, i), sprintf("%d. %s", i, q$q), choices = ch, selected = character(0)),
        shiny::uiOutput(sprintf("quizfb_%s_%d", L$id, i)))
    }),
    shiny::actionButton(paste0("check_", L$id), "Check my answers", class = "btn-primary"),
    shiny::uiOutput(paste0("quizscore_", L$id), class = "mt-3"))
}

about_page <- function() {
  htmltools::div(class = "bl-reading",
    htmltools::h2("About BreedLab"),
    htmltools::p("BreedLab is a learning companion for students and early-career scientists who run field trials,",
      "built first for MSc students at the West Africa Centre for Crop Improvement (WACCI), University of Ghana."),
    htmltools::p("It teaches by doing. Each lab gives you your own simulated data on a virtual field with real slopes",
      "and soil patterns, then marks your design, your numbers and your interpretation. When you are ready to analyse",
      "your own thesis data, use a full analysis tool such as GenTriSE, R-Instat or R."),
    htmltools::h3(class = "h5", "Your data and privacy"),
    htmltools::p("BreedLab stores only your learner code and your progress: which lessons you opened and your quiz and lab",
      "scores. It does not ask for your name, email or password. Scores may be used, without codes or names, to improve",
      "the lessons; if your class takes part in a study, your lecturer will ask for your consent first."),
    htmltools::h3(class = "h5", "Using it on a weak connection"),
    htmltools::p("Lessons are mostly text and small figures, so they use little data. An offline copy that works with no",
      "internet will follow."),
    htmltools::h3(class = "h5", "Author"),
    htmltools::p("Benjamin Narh-Madey, West Africa Centre for Crop Improvement (WACCI), University of Ghana, and",
      "Department of Genetics and Medical Genetics, University of Wisconsin-Madison, USA."))
}
