# RM-01: Nostr keys on Handshake names

Status: **draft** · Record version: `nostr1`

This document defines the `_nostr` record: how the owner of a Handshake name
says which Nostr public key speaks for an address such as `hi@yourname`,
and how anyone can check it. It covers identity only. Mail is in
[RM-02](02-mail.md), so a wallet, chat app or website can use this document
without the other.

The words MUST, SHOULD and MAY are used as in
[RFC 2119](https://www.rfc-editor.org/rfc/rfc2119).

## 1. Addresses

An address is `<local>@<name>`. `<name>` alone means `_@<name>`, the name
itself.

- `<name>` is a Handshake name or a subdomain of one: labels of 1 to 63
  characters from `a-z`, `0-9` and `-`, not starting or ending with `-`,
  separated by dots. Internationalised names are used in their `xn--` form.
- `<local>` is `_`, or 1 to 63 characters from `a-z`, `0-9`, `-` and `_`,
  starting and ending with a letter or digit. It has no dots, since a dot
  would add a DNS label.
- Readers MUST lower-case an address before using it, and ignore spaces around
  it and one trailing dot.
- The record's owner name (section 2) MUST fit in 253 characters.

Clients SHOULD show `_@<name>` as `<name>`.

## 2. Where the record is

The record is a DNS `TXT` record. There are two places for it, and an owner can
use either:

| Address | Simple: at the name itself | Full: under `_nostr` |
|---|---|---|
| `yourname` | `yourname` | `_nostr.yourname` |
| `hi@yourname` | `yourname`, with `name=hi` | `hi._nostr.yourname` |
| `ana@blog.ismael` | `blog.ismael`, with `name=ana` | `ana._nostr.blog.ismael` |

**The simple record** is the easiest way to start: for a top-level name, one
`TXT` record in the name's on-chain data, set from a wallet, with no nameserver.
On-chain data holds up to 512 bytes per name, so it suits a few addresses, and
changes take hours ([section 6](#6-security)).

**The full record** needs a nameserver with a DNSSEC-signed zone. It suits
owners with many addresses, or who want changes to take effect quickly. If both
exist, the full record wins, so an owner can move to it later without waiting
for the chain.

A record at `hi.yourname` is for the address `hi.yourname`, and a reader MUST
NOT use it for `hi@yourname`. A subdomain can belong to someone else, who would
then receive that address's mail.

## 3. Value

Pairs of `key=value`, separated by `;`:

```
v=nostr1;pk=<npub, or 64 hex characters>[;name=<local>][;relays=<urls>][;inbox=<urls>][;pic=<url>]
```

| Key | Required | Meaning |
|---|---|---|
| `v` | yes, first | The version, `nostr1`. |
| `pk` | yes | The public key: an `npub` ([NIP-19](https://github.com/nostr-protocol/nips/blob/master/19.md)), or the same key as 64 hex characters. |
| `name` | simple record only | Which `<local>` the record is for. Absent or `_` means the name itself. |
| `relays` | no | Relays where the key publishes, separated by commas. |
| `inbox` | no | Relays where the address receives private messages, separated by commas. Defined in [RM-02](02-mail.md#2-the-inbox). |
| `pic` | no | An `https://` address of a picture for the address. |

Examples:

```
_nostr.yourname.        TXT "v=nostr1;pk=npub1g25pn33456mw5z0x9hlne3utmuytf5q2fvph3ylq4n2knahk39uq6er745"
hi._nostr.yourname.     TXT "v=nostr1;pk=npub1l7nwma4v2m29qxup7kcvsatep2ptc0k85zpx0xre62c8fc3jwqeqtqj089;inbox=wss://nos.lol"
yourname.               TXT "v=nostr1;name=hi;pk=npub1l7nwma4v2m29qxup7kcvsatep2ptc0k85zpx0xre62c8fc3jwqeqtqj089;inbox=wss://nos.lol"
```

### Publishing

- Publishers MUST write `v=nostr1` first, and keys and `pk` in lower case.
- Publishers SHOULD write `pk` as an `npub`. It has a checksum, so a typing
  mistake is noticed instead of naming another key, and it can't be confused
  with a private key, which in hex looks the same as a public one.
- Earlier drafts allowed only hex, and readers made for them ignore a record
  with an `npub`. Until those are updated, a publisher MAY keep writing hex.
- A tool that writes records MUST refuse an `nsec`, and an `npub` whose checksum
  is wrong.
- Publishers MUST NOT name two different keys for one address in the same place.
- Publishers SHOULD publish one record per address, and keep it within 255
  bytes, so that it fits in one DNS string.
- A tool that changes a record MUST keep the keys it doesn't know.
- An owner who publishes in both places SHOULD keep them the same. See
  [section 6](#6-security).

### Parsing

A reader takes each `TXT` record, joins its strings with nothing in between,
and then:

1. Ignores the record unless its first pair is `v=nostr1`. `nostr10` and
   `nostr2` don't match.
2. Splits on `;`, and each part at its first `=`. Spaces around `;`, `=` and
   `,` don't count. Keys, `pk`, `name` and the version are case-insensitive.
3. If a key appears twice, uses the first.
4. Turns `pk` into 32 bytes, from either form, and compares keys only in that
   form. Ignores the record if `pk` is missing or is neither a valid `npub`
   (63 characters, with a correct checksum) nor 64 hex characters.
5. In `relays` and `inbox`, keeps only `wss://` and `ws://` URLs, removes
   trailing slashes, and keeps each URL once. A bad entry is skipped; the
   others still count.
6. Ignores a `pic` that isn't a valid `https://` address, but not the record.
7. Ignores keys it doesn't know. This is how the format grows without a new
   version.

## 4. Resolving an address

Input: an address. Output: one public key, with its `relays`, `inbox` and
`pic`; or one of the failures below.

1. Parse the address. If it breaks section 1, fail with `invalid-address`.
2. Look up `TXT` at the full record's place, under `_nostr`, and [judge the answer](#judging-an-answer).
3. If that gives a key, it is the result. If it is `ambiguous`, fail with that:
   the simple record isn't tried.
4. Otherwise look up `TXT` at the name itself and judge it, counting only
   records whose `name` is the address's `<local>`. For `_`, records in
   nostr.name's format ([section 5](#5-compatibility)) SHOULD count too.
5. If that gives a key or is `ambiguous`, that is the result. Otherwise report
   the failure from step 2.

Under `_nostr`, `name` is ignored: the owner name already says which
address the record is for.

### Judging an answer

| Code | When |
|---|---|
| `unreachable` | No answer came. |
| `resolver-error` | The answer is an error other than `NXDOMAIN`, such as `SERVFAIL`. Validating resolvers also answer `SERVFAIL` for wrong signatures. |
| `not-validated` | The answer isn't proven ([below](#validation)). This applies to "no such record" answers as well. |
| `no-record` | Proven, but no record counts. |
| `ambiguous` | The records that count name two or more keys. |
| (a key) | All the records that count name the same key. Their `relays` and `inbox` lists are joined, and the first valid `pic` is used. |

The first row that applies wins. `no-record`, `ambiguous` and `invalid-address`
are definite. `unreachable`, `resolver-error` and `not-validated` prove nothing
either way: a client SHOULD try again later, and MUST NOT treat them as proof
that the address is gone.

Resolvers SHOULD use these codes, so that applications can switch between them.

### Validation

A record counts only if it is proven to come from the owner of the name. A
reader MUST use one of these:

- **Its own proof.** It checks the name's data against the Handshake chain
  (an Urkel proof against block headers it has verified), and for a full
  record, the DNSSEC chain from the on-chain `DS` record down.
- **A validating Handshake resolver it trusts**, such as hnsd or Dit, whose
  answer has the `AD` flag. Nothing protects that flag on the way, so the
  resolver MUST be on the same device, on a trusted local network, or reached
  over an authenticated channel such as DNS over HTTPS.

A client MUST NOT treat an unproven record as valid, not even with a warning,
because an unproven key may be an attacker's.

### Resolver differences for the simple record

- hnsd answers `TXT` at a top-level name from the chain, even when the name
  also has nameservers.
- hsd does so only when the name has no nameservers. Otherwise the zone's own
  `TXT` comes back.

An owner who has nameservers and relies on the simple record SHOULD therefore
publish the same record on the chain and in the zone.

## 5. Compatibility

**NIP-05.** Addresses here have the same form as
[NIP-05](https://github.com/nostr-protocol/nips/blob/master/05.md) identifiers.
An owner MAY also serve `/.well-known/nostr.json` for clients that only know
NIP-05. If the two disagree, the record is right.

A client that shows an address on a Nostr profile SHOULD also check that the
profile (kind `0`) claims it in its `nip05` field, so that both sides agree.

**nostr.name.** [nostr.name](https://github.com/H4ckB4s3/nostr-name) uses a
`TXT` record at the name itself: `nostr:<npub>`, `nostr=<npub>` or only the
`npub`. A reader SHOULD accept these in step 4 for the name itself, so that
people who already have one can receive mail, and MUST NOT accept them for
another `<local>`. They give a key and nothing else: the inbox comes from the
key's own relay list, as in [RM-02](02-mail.md#2-the-inbox).

## 6. Security

- **Follow keys, not names.** Names expire and are sold. A client MUST store
  the public key of a contact, not only the address. If the address later names
  another key, that is a different identity until the user decides otherwise.
- **A sold name keeps its old records.** Transferring a Handshake name changes
  its owner, not its data. Until the new owner changes them, `TXT` records on
  the chain still name the seller's key, and nameserver records still point to
  the seller's nameserver, which can answer for any address under the name. The
  proof is valid, so **mail to the name goes to the seller**, and readers can't
  tell from the record. A new owner MUST replace or remove the old `TXT`,
  nameserver and `DS` records before using the name as an address, and wait for
  the change to take effect. A reader that sees the name's owner on the chain
  SHOULD tell the user when it has changed since they last wrote to that name.
- **Old simple records.** Someone who can block the full record's lookup can make
  a reader use the simple one. That record is still the owner's, but it may be out
  of date. After changing a key, an owner MUST update or remove the simple
  record too.
- **Changes on the chain are slow.** They take effect at the next tree update,
  every 36 blocks (about 6 hours), and old values stay public for ever.
- **Everything here is public.** Anyone can link an address to its key. Giving
  two addresses the same key links them to each other.
- **Pictures** are fetched from a server the owner chose, which then learns the
  reader's IP address. Clients SHOULD let users turn this off, or fetch pictures
  only for contacts. If the last part of the picture's path is a SHA-256 hash
  (64 hex characters, with or without a file extension), the picture's bytes
  MUST match it, so the server can't swap the picture.

## 7. Test cases

[`tests/vectors.json`](tests/vectors.json) has addresses, records and whole
lookups with their expected results. An implementation of this document SHOULD
pass all of them.
