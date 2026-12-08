#!/usr/bin/env python3
"""Persistent 2D -> 3D conversion bridge using the official open-source RDKit
(BSD-3-Clause). No proprietary components.

Protocol (JSON lines over stdio):
  in:  {"id": "<token>", "kind": "smiles" | "mol", "data": "<structure>"}
  out: {"id": "<token>", "molfile": "<3D molblock>"}
       or {"id": "<token>", "error": "<message>"}
  Prints {"ready": true} once RDKit is loaded.
"""
import json
import os
import sys

RDDIR = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rdkit')
if RDDIR and os.path.isdir(RDDIR):
    sys.path.insert(0, RDDIR)


def convert(kind, data):
    """Convert a SMILES string or a molblock into a 3D molblock.

    Pipeline: parse -> AddHs -> ETKDGv3 embedding (ETKDG fallback) ->
    MMFF94 optimisation (UFF fallback) -> MolToMolBlock. The rdkit import is
    inside the function so the process can announce readiness before the
    (slow) RDKit import starts, and so an import failure is reported per
    request instead of killing the bridge silently.
    """
    from rdkit import Chem
    from rdkit.Chem import AllChem

    if kind == 'smiles':
        mol = Chem.MolFromSmiles(data)
    elif kind == 'mol':
        mol = Chem.MolFromMolBlock(data)
    else:
        raise ValueError('unsupported kind: ' + str(kind))
    if mol is None:
        raise ValueError('RDKit 无法解析该结构')

    mol = Chem.AddHs(mol)
    params = AllChem.ETKDGv3()
    params.randomSeed = 0xF00D
    params.maxIterations = 200
    status = AllChem.EmbedMolecule(mol, params)
    if status != 0:
        status = AllChem.EmbedMolecule(mol, AllChem.ETKDG())
    if status != 0:
        raise ValueError('3D 坐标生成失败（无法嵌入该结构）')

    try:
        AllChem.MMFFOptimizeMolecule(mol, maxIters=500)
    except Exception:
        try:
            AllChem.UFFOptimizeMolecule(mol, maxIters=500)
        except Exception:
            pass

    return Chem.MolToMolBlock(mol)


def main():
    """Serve the JSON-lines protocol until stdin closes.

    One request per line; every response echoes the request id so concurrent
    callers can be matched. Malformed input gets an error line instead of
    crashing the bridge, and stdout is flushed after each reply so the parent
    never waits on buffering.
    """
    sys.stdout.write(json.dumps({'ready': True}) + '\n')
    sys.stdout.flush()
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            sys.stdout.write(json.dumps({'id': '', 'error': 'invalid request json'}) + '\n')
            sys.stdout.flush()
            continue
        rid = str(req.get('id', ''))
        kind = req.get('kind')
        data = req.get('data') or ''
        try:
            molfile = convert(kind, data)
            sys.stdout.write(json.dumps({'id': rid, 'molfile': molfile}, ensure_ascii=False) + '\n')
        except Exception as exc:
            msg = str(exc) or exc.__class__.__name__
            sys.stdout.write(json.dumps({'id': rid, 'error': msg}, ensure_ascii=False) + '\n')
        sys.stdout.flush()


if __name__ == '__main__':
    main()
