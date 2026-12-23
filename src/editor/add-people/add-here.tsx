import { useEditorState } from '../editor-context';
import { AddButton } from './add-button';
import { NameForm } from './name-form';
import { buttonOf, nameOf, placeOf, type Target } from './target';
import type { AddPeople } from './use-add-people';

/** Grows over the heading of its own group, not over the cards of the one above. */
const AWAY_FROM_CARDS =
  'pointer-coarse:before:-top-1 pointer-coarse:before:-right-3.5 pointer-coarse:before:-bottom-3.5 pointer-coarse:before:-left-1';

/** A button, or the input it has opened. */
export function AddHere({
  adding,
  target,
  text,
  label,
  showsText = true,
}: {
  readonly adding: AddPeople;
  readonly target: Target;
  readonly text: string;
  readonly label: string;
  readonly showsText?: boolean;
}) {
  const map = useEditorState(state => state.document);
  const place = placeOf(target);
  if (adding.target && placeOf(adding.target) === place) {
    return (
      <NameForm
        label={nameOf(adding.target, map)}
        placeholder={
          adding.target.kind === 'group' ? 'Name of the group' : 'Name'
        }
        name={adding.draft}
        error={adding.error}
        onNameChange={adding.type}
        onSubmit={adding.submit}
        onCancel={adding.cancel}
        onLeave={adding.leave}
      />
    );
  }
  const isOnCluster = target.kind === 'member' && target.from === 'cluster';
  return (
    <AddButton
      text={text}
      label={label}
      showsText={showsText}
      takesFocus={adding.returnTo === buttonOf(target)}
      onBlur={adding.forgetReturn}
      onClick={() => adding.switchTo(target)}
      className={isOnCluster ? AWAY_FROM_CARDS : undefined}
    />
  );
}
