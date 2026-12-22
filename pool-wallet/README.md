# pool-wallet

Source for `cowl/js/vendor/cowl-pool-wallet.js`: the private wallet for the Tacit EVM pools on Robinhood Chain (4663).
It is one self-contained ES module (shield, private send, unshield), with the snarkjs prove worker inlined as a string.

## Build

It needs Node 20+ and a checkout of tacit's `dapp/` files at commit f8af997
([github.com/src-company/tacit](https://github.com/src-company/tacit), MIT):

```bash
git clone https://github.com/src-company/tacit ../tacit && git -C ../tacit checkout f8af997
npm ci
node build.mjs ../tacit/dapp browser        # writes dist/cowl-pool-wallet.js and dist/cowl-pool-wallet.meta.json
cp dist/cowl-pool-wallet.js ../cowl/js/vendor/cowl-pool-wallet.js
```

`dist/cowl-pool-wallet.meta.json` lists every input file. `node build.mjs <dapp dir> node` builds the same code for Node
(used by local tests, which are not in this folder).

The proving files it loads (`cowl/pool/transact.wasm`, `transact_final.zkey`, `transact_vk.json`) are tacit's ceremony
files; see `cowl/pool/NOTICE.txt`.

## License

The built bundle inlines GPL-3.0 code (snarkjs 0.7.6, ffjavascript 0.3.1, wasmcurves and their iden3 helpers), so
`cowl/js/vendor/cowl-pool-wallet.js` is distributed under the GNU General Public License v3.0; the full text is in
[COPYING](COPYING). The source files in this folder are under the same licence. The components it includes and their
licences are listed in `cowl/js/vendor/cowl-pool-wallet.LICENSE.txt`.
