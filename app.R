# BreedLab: learn field trial design and analysis by doing it.
library(shiny)
library(bslib)

for (f in sort(list.files("R", pattern = "\\.R$", full.names = TRUE))) source(f, local = TRUE)

LESSONS <- load_lessons()

ui <- page_navbar(
  id = "nav",
  title = tags$span(bl_logo(30), "BreedLab", tags$span(class = "bl-tag d-none d-md-inline", "learn trials by doing them")),
  window_title = "BreedLab",
  theme = bl_theme(),
  fillable = FALSE,
  header = tags$head(
    tags$link(rel = "stylesheet", href = "styles.css"),
    tags$link(rel = "icon", type = "image/svg+xml", href = "favicon.svg"),
    tags$meta(name = "viewport", content = "width=device-width, initial-scale=1"),
    tags$script(src = "breedlab.js")),
  nav_panel("Course", value = "home", uiOutput("home")),
  nav_panel("Lesson", value = "lesson", uiOutput("lesson")),
  nav_panel("About", value = "about", about_page()),
  footer = div(class = "container-fluid", bl_footer())
)

server <- function(input, output, session) {
  con <- store_open()
  session$onSessionEnded(function() store_close(con))

  learner <- reactiveVal(NULL)
  current <- reactiveVal(NULL)
  tick <- reactiveVal(0)  # bumps when progress changes

  set_learner <- function(code) {
    learner(code)
    session$sendCustomMessage("bl_save_code", code)
  }

  observeEvent(input$stored_code, ignoreNULL = FALSE, once = TRUE, {
    code <- clean_learner_code(input$stored_code)
    if (!is.na(code) && learner_exists(con, code)) set_learner(code) else set_learner(learner_create(con))
  })

  observeEvent(input$use_code, {
    code <- clean_learner_code(input$other_code)
    if (is.na(code) || !learner_exists(con, code)) {
      showNotification("That code was not found. Check it and try again.", type = "warning")
    } else {
      set_learner(code); tick(tick() + 1)
      showNotification(paste("Welcome back. Now using", code), type = "message")
    }
  })

  summary <- reactive({
    tick(); req(learner())
    progress_summary(con, learner(), names(LESSONS))
  })

  output$home <- renderUI(home_page(LESSONS, if (is.null(learner())) NULL else summary(), learner()))

  # One "Open lesson" button per ready lesson.
  lapply(names(LESSONS), function(id) observeEvent(input[[paste0("open_", id)]], {
    current(id)
    progress_add(con, learner(), id, "read")
    tick(tick() + 1)
    nav_select("nav", "lesson")
    session$sendCustomMessage("bl_scroll_top", 1)
  }))
  observeEvent(input$back_home, nav_select("nav", "home"))

  output$lesson <- renderUI({
    id <- current()
    if (is.null(id)) return(bl_note("info", "Choose a lesson on the Course page."))
    lesson_page(LESSONS[[id]], learner())
  })

  register_labs(input, output, session, con, learner, tick)

  # Quiz marking, one observer per lesson.
  lapply(names(LESSONS), function(id) {
    L <- LESSONS[[id]]
    if (!length(L$quiz)) return(NULL)
    observeEvent(input[[paste0("check_", id)]], {
      given <- vapply(seq_along(L$quiz), function(i) {
        v <- input[[sprintf("quiz_%s_%d", id, i)]]; if (is.null(v)) NA_integer_ else as.integer(v) }, 0L)
      if (all(is.na(given))) { showNotification("Answer at least one question first.", type = "warning"); return() }
      m <- mark_quiz(L$quiz, given)
      progress_add(con, learner(), id, "quiz", m$score, m$total)
      tick(tick() + 1)
      for (i in seq_along(L$quiz)) local({
        j <- i; ok <- m$correct[j]; q <- L$quiz[[j]]; answered <- !is.na(given[j])
        output[[sprintf("quizfb_%s_%d", id, j)]] <- renderUI(
          if (!answered) bl_note("warn", "Not answered.")
          else bl_note(if (ok) "good" else "bad", htmltools::strong(if (ok) "Right. " else "Not quite. "),
            if (!ok) htmltools::span(sprintf("The answer is: %s. ", q$choices[[q$answer]])), q$why))
      })
      output[[paste0("quizscore_", id)]] <- renderUI(bl_note(if (m$pct >= 60) "good" else "warn",
        htmltools::strong(sprintf("You scored %d of %d (%d%%).", m$score, m$total, m$pct)),
        if (m$pct < 60) " Read the feedback, look again at the lesson, and try once more."
        else if (id %in% LAB_IDS) " Well done. Now try the lab: the lesson counts as done when the lab also reaches 60%."
        else " Well done. This lesson now counts as done."))
    })
  })
}

shinyApp(ui, server)
