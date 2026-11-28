# CalVer Action

A git tagging action using [calendar versioning](https://calver.org) in the
`YYYY.MM.MICRO` format.

## Dependencies

- This action requires the `contents: write` permission in order to push the tag
  to the remote
- This action assumes and requires the use of the `actions/checkout` action in
  order to have authenticated access to the remote, the action will reuse the
  `GITHUB_TOKEN` from this action

## Inputs

The following inputs are available:

| Name     | Type   | Default | Description                                                              |
| -------- | ------ | ------- | ------------------------------------------------------------------------ |
| `prefix` | String | `''`    | Text placed before the version in tag names (e.g. `v` gives `v2025.2.0`) |

> [!Warning] If prefix is supplied, then exist tags with a different prefix (or
> none) are ignored during this actions execution for determining the latest
> version, therefore several prefixes can be versioned independently in the same
> repository if that is desired.

## Outputs

The following outputs are available:

| Name                     | Type   | Description                                                                                |
| ------------------------ | ------ | ------------------------------------------------------------------------------------------ |
| `currentVersion`         | String | The latest CalVer version before this commit was tagged, without the prefix. Empty if none |
| `currentVersionPrefixed` | String | `currentVersion` with the prefix, i.e. the full tag name. Empty if none                    |
| `nextVersion`            | String | The CalVer version for this commit without the prefix, newly created or already on `HEAD`  |
| `nextVersionPrefixed`    | String | `nextVersion` with the prefix, i.e. the full tag name. Empty if prefix not supplied        |

## Examples

### Without prefixing

```yaml
name: my-workflow

on:
  push:
    branches: ['main']

permissions:
  contents: write

jobs:
  my-job:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2
      - name: Calculate calendar version and apply tag
        uses: anthonygrimes/calver-action@<version>
        id: versioning
      - name: Other step
        uses: <org>/<action>@<version>
        with:
          input: ${{steps.versioning.outputs.nextVersion}}
```

### With prefixing

```yaml
name: my-workflow

on:
  push:
    branches: ['main']

permissions:
  contents: write

jobs:
  my-job:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2
      - name: Calculate calendar version and apply tag
        uses: anthonygrimes/calver-action@<version>
        id: versioning
        with:
          prefix: v
      - name: Other step
        uses: <org>/<action>@<version>
        with:
          input: ${{steps.versioning.outputs.nextVersionPrefixed}}
```

## Behind the scenes

Calver action lists every tag on `origin`, ignoring any that are not exactly
`<prefix>YYYY.MM.MICRO` (if `prefix` was set, or default to `YYYY.MM.MICRO` if
not), and then:

1. If the checked-out commit (`HEAD`) already has a tag in the expected pattern,
   it will return that tag and create nothing. Re-running a workflow will not
   produce a second version for the same commit.
2. If there is no tag in the expected pattern, or the latest tag is from an
   earlier month, it tags `YYYY.MM.0` for the current month (UTC). Micro will
   always start with `0`.
3. If the latest tag is from the current month, it increments `MICRO` (e.g.
   `2025.2.3` becomes `2025.2.4`).
4. If the latest tag is dated after the current month, the step **fails** with
   an error naming the tag.
5. The newly created tag is then pushed to `origin`. If the tag exists the step
   **fails** with an error naming the tag.
