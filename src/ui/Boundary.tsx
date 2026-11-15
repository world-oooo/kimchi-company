// Error boundaries. A card, paper or room of head office that fails to draw is set aside on its own
// instead of taking the whole screen (and the clock) down with it; anything else that fails leaves a
// way back to the title with the game saved.
import { Component, Fragment, type ReactNode } from 'react';
import { store } from '../game/store';

interface Props {
  children: ReactNode;
  /** Called once when something inside fails to draw. */
  onError: (error: unknown) => void;
}

export class Boundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Around everything: a plain screen with a way out, in place of an empty window. */
export class AppBoundary extends Component<{ children: ReactNode }, { failed: boolean; tries: number }> {
  state = { failed: false, tries: 0 };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  private retry = () => this.setState((s) => ({ failed: false, tries: s.tries + 1 }));

  private toTitle = () => {
    try {
      store.quitToTitle();
    } catch (err) {
      console.error(err);
      store.game = null;
      store.go('title');
    }
    this.retry();
  };

  render() {
    if (!this.state.failed) return <Fragment key={this.state.tries}>{this.props.children}</Fragment>;
    return (
      <div className="crash" role="alert">
        <div className="sheet">
          <h2>화면을 그리다가 문제가 생겼어요</h2>
          <p className="dim">진행은 자동 저장돼 있어요. 다시 시도하거나, 저장하고 제목 화면으로 돌아가세요.</p>
          <div className="sheet-actions">
            <button className="btn ghost" onClick={this.toTitle}>
              저장하고 제목으로
            </button>
            <button className="btn primary" onClick={this.retry}>
              다시 시도
            </button>
          </div>
        </div>
      </div>
    );
  }
}
