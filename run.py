"""Run the CLI without installing: python run.py <command> ..."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "src"))
from basis_explorer.cli import main
main()
