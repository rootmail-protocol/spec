# Rootmail

An open standard for mail between Handshake names, delivered over Nostr.

You write to `hola@yourname` as you would to an email address. The Handshake
name says which key and which relays receive the message, and the message
travels encrypted as a standard Nostr private message. There is no mail server,
and no provider owns the address.

```
hola._nostr.yourname.  TXT  "v=nostr1;pk=<64 hex>;inbox=wss://nos.lol,wss://relay.example.com"
```

**Status: draft.** Anything can still change.

## Documents

| | Defines | For |
|---|---|---|
| [RM-01: Nostr keys on Handshake names](01-name-record.md) | The `_nostr` TXT record, and how to resolve and prove it | Anything that shows or looks up a Nostr identity |
| [RM-02: Rootmail](02-mail.md) | The inbox, the message, delivery and checking the sender | Mail clients and inbox relays |

## Test cases

[`tests/vectors.json`](tests/vectors.json) holds the RM-01 test cases as plain
JSON, for any language:

- `addresses`: an address, and how it parses (`null` if it is invalid).
- `records`: one TXT value, and what it says (`null` if it doesn't count).
- `resolve`: the answers a resolver gives, and the expected result. In
  `answers`, a missing name is a proven "no such record", and `"unreachable"`
  means no answer came. `validated` is `true` and `rcode` is `NOERROR` unless
  the case says otherwise. Cases marked `optional` test a MAY.

To run them against a JavaScript resolver with
[ona-resolve](https://github.com/galetaire/ona/tree/main/packages/ona-resolve)'s
interface:

```
node tests/run.js ../ona/packages/ona-resolve
```

## Implementations

| | RM-01 | RM-02 |
|---|---|---|
| [Ona](https://github.com/galetaire/ona) (Umbrel, Windows, Android) | yes, except `pic` in its JavaScript resolver | the draft is based on it; not yet checked rule by rule |

## Licence

[MIT](LICENSE), for the text, the test cases and the code.
