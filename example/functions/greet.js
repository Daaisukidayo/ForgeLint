// The custom function $greet accepts a name
module.exports = {
    name: "greet",
    params: ["name"],
    code: "Hello, $env[name]!",
}
