import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import BackButton from '../components/BackButton.jsx'
import ProfileCard from '../components/ProfileCard.jsx'
import BlockButton from '../components/BlockButton.jsx'
import { useAuth } from '../lib/auth.jsx'
import { useBlocks } from '../lib/blocks.jsx'
import NotFound from './NotFound.jsx'
import { useTitle } from '../lib/useTitle.js'
import ReportButton from '../components/ReportButton.jsx'
import { teenCards, useInbox } from '../lib/inbox.jsx'

// Another player's public profile. Teen profiles are hidden by the database.
export default function PlayerPage() {
  const { id } = useParams()
  const [state, setState] = useState({ status: 'loading', profile: null })
  const auth = useAuth()
  const blocks = useBlocks()
  const inbox = useInbox()

  const activeTeen = auth.isTeen && auth.profile?.account_status === 'active'

  useEffect(() => {
    let active = true
    setState({ status: 'loading', profile: null })
    supabase
      .from('profiles')
      .select('id, display_name, positions, skill, play_style, years_playing, bio, account_type, created_at, home_court_id, home_court_name, photo_path')
      .eq('id', id)
      .maybeSingle()
      .then(async ({ data, error }) => {
        // Teens' profiles aren't public. An approved teen can still see another teen's username, positions and photo.
        let profile = data
        if (!profile && !error && activeTeen) profile = (await teenCards([id]).catch(() => new Map())).get(id) || null
        if (!active) return
        setState({ status: error ? 'error' : 'ready', profile })
      })
    return () => {
      active = false
    }
  }, [id, activeTeen])

  useTitle(state.profile ? state.profile.display_name : 'Player')

  if (state.status === 'loading') return <div className="page"><div className="skeleton" /></div>
  if (!state.profile) return <NotFound what="player" />
  const p = state.profile
  const isOther = auth.user && auth.user.id !== p.id
  const chat = isOther ? inbox?.chatWith(p.id) : null
  // Adults message adults, and approved teens message teens. Never across.
  const sameKind = auth.isTeen ? activeTeen && p.account_type === 'teen' : p.account_type === 'adult'
  const canMessage = isOther && sameKind && !blocks.isBlocked(p.id)
  return (
    <div className="page">
      <BackButton />
      {blocks.isBlocked(state.profile.id) && <p className="note-dashed">You blocked this player.</p>}
      <ProfileCard profile={state.profile} />
      {canMessage && (
        <Link className="btn btn-primary" style={{ alignSelf: 'flex-start' }} to={chat ? `/inbox/${chat.id}` : `/inbox/new?to=${p.id}`}>
          {chat ? 'Open chat' : `Message ${p.display_name}`}
        </Link>
      )}
      {isOther && (
        <>
          <BlockButton playerId={state.profile.id} name={state.profile.display_name} />
          <ReportButton kind="player" targetId={state.profile.id} />
        </>
      )}
    </div>
  )
}
