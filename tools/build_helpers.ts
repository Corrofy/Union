// Union is Linux/Wayland only: the native helpers the Mac build compiled from Swift and Objective-C are gone, so there
// is nothing to build or cache here. The step remains in the root store's prepare for older roots that still ask for it.
console.log("helpers: none to build on Linux")
