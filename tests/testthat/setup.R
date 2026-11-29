root <- normalizePath(file.path("..", ".."))
for (f in sort(list.files(file.path(root, "R"), pattern = "\\.R$", full.names = TRUE))) source(f)
LESSON_DIR <- file.path(root, "lessons")
