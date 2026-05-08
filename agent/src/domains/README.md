# domains/

Business logic lives here. A domain holds the service + repository layers for a bounded slice of functionality.

Scope is flexible — a domain can be per agent (e.g. `demo/`), per tenant (e.g. `mab/`), or any other grouping that makes sense. Tools call into a domain's service layer; they never reach into the repository directly.
