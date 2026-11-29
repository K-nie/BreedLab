# Look and feel: theme, logo, page frame and small building blocks shared by every page.

BL_COLOURS <- list(green = "#2F6B3B", leaf = "#5E9B4C", soil = "#8A5A2B", sand = "#F6F1E7",
  ink = "#1F2A24", sky = "#2C5F8A", warn = "#B5651D", bad = "#A23B2A", good = "#2F7D4A")

bl_theme <- function() {
  bslib::bs_theme(version = 5, bg = "#FFFFFF", fg = BL_COLOURS$ink, primary = BL_COLOURS$green,
    secondary = BL_COLOURS$soil, success = BL_COLOURS$good, info = BL_COLOURS$sky,
    warning = BL_COLOURS$warn, danger = BL_COLOURS$bad,
    base_font = bslib::font_collection("Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"),
    heading_font = bslib::font_collection("Georgia", "Cambria", "serif"),
    "border-radius" = "0.6rem")
}

#' The BreedLab mark: a small field of plots in blocks, with one seedling.
bl_logo <- function(size = 34) {
  htmltools::HTML(sprintf(paste0(
    '<svg class="bl-logo" width="%d" height="%d" viewBox="0 0 40 40" role="img" aria-label="BreedLab">',
    '<rect x="1" y="1" width="38" height="38" rx="8" fill="%s"/>',
    '<g fill="#F6F1E7">',
    '<rect x="6" y="20" width="7" height="6" rx="1"/><rect x="16.5" y="20" width="7" height="6" rx="1"/><rect x="27" y="20" width="7" height="6" rx="1"/>',
    '<rect x="6" y="28.5" width="7" height="6" rx="1" opacity=".75"/><rect x="16.5" y="28.5" width="7" height="6" rx="1" opacity=".75"/><rect x="27" y="28.5" width="7" height="6" rx="1" opacity=".75"/>',
    '</g>',
    '<path d="M20 18 V9" stroke="#F6F1E7" stroke-width="2" stroke-linecap="round"/>',
    '<path d="M20 12 C 15 12 13 9 13 6 C 17 6 20 8 20 12 Z" fill="#B9DB8F"/>',
    '<path d="M20 10 C 25 10 27 7 27 4 C 23 4 20 6 20 10 Z" fill="#B9DB8F"/>',
    '</svg>'), size, size, BL_COLOURS$green))
}

#' A titled card with an optional icon.
bl_card <- function(title, ..., icon_name = NULL, class = NULL) {
  bslib::card(class = class,
    bslib::card_header(htmltools::tagList(if (!is.null(icon_name)) shiny::icon(icon_name), " ", title)),
    bslib::card_body(...))
}

#' A coloured message box: kind is "good", "warn", "bad" or "info".
bl_note <- function(kind = "info", ...) {
  htmltools::div(class = paste("bl-note", paste0("bl-note-", kind)), ...)
}

#' Markdown text to HTML (lesson content is written in Markdown).
md <- function(x) {
  if (is.null(x) || !length(x) || !nzchar(paste(x, collapse = ""))) return(NULL)
  htmltools::HTML(commonmark::markdown_html(paste(x, collapse = "\n"), extensions = TRUE))
}

bl_footer <- function() {
  htmltools::tags$footer(class = "bl-footer",
    htmltools::div(sprintf("BreedLab %s. Copyright %s Benjamin Narh-Madey. All rights reserved.",
      bl_version(), format(Sys.Date(), "%Y"))),
    htmltools::div("Lessons, quizzes and labs for learning field trial design and analysis."))
}

bl_version <- function() {
  d <- tryCatch(read.dcf("DESCRIPTION", fields = "Version")[1, 1], error = function(e) NA)
  if (is.na(d)) "0.1.0" else d
}
