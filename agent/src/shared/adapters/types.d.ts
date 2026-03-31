export interface StrandsAdapter<TInput, TEvent> {
  run: (input: TInput) => AsyncGenerator<TEvent, void, undefined>;
}
