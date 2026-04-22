package main

import (
	"fmt"
	"net/http"
)

func main() {
	port := ":8080"
	fmt.Printf("Dashboard starting at http://localhost%s\n", port)
	http.Handle("/", http.FileServer(http.Dir(".")))
	http.ListenAndServe(port, nil)
}
