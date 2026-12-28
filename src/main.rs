#![deny(clippy::unwrap_used)]
#![deny(dead_code)]
#![deny(unused_variables)]

use clap::Parser;
use eyre::{Context, Result};
use popkill::{host, install};

mod cli;
use cli::{Cli, Command};

fn main() -> Result<()> {
    let args: Vec<String> = std::env::args().collect();
    if host::launched_by_firefox(&args) {
        // stdout carries the protocol; errors go to stderr, which Firefox shows in its console.
        return host::serve(
            &mut std::io::stdin().lock(),
            &mut std::io::stdout().lock(),
            &host::log_path()?,
        );
    }

    match Cli::parse().command {
        Command::Install => {
            let binary = std::env::current_exe().context("locate this binary")?;
            let path = install::install(&install::hosts_dir()?, &binary)?;
            println!("wrote {}", path.display());
        }
    }
    Ok(())
}
