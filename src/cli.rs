use clap::{Parser, Subcommand};

#[derive(Parser)]
#[command(
    name = "popkill",
    about = "Native messaging host for the popkill Firefox extension",
    version = env!("BUILD_VERSION"),
    after_help = "Events are logged to: ~/.local/share/popkill/logs/popkill.log",
)]
pub struct Cli {
    #[command(subcommand)]
    pub command: Command,
}

#[derive(Subcommand)]
pub enum Command {
    /// Register this binary with Firefox as the extension's native host
    Install,
}
