import React from 'react';
import { Link, withRouter } from 'react-router-dom';

class LoginPage extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      username: '',
      password: '',
      isEmpty: false,
      wrongUsername: false,
      incorrectPassword: false,
    };
    this.handleChange = this.handleChange.bind(this);
    this.handleSubmit = this.handleSubmit.bind(this);
  }

  handleChange(event) {
    const { name, value } = event.target;
    this.setState({
      [name]: value,
    });
  }

  handleSubmit(event) {
    event.preventDefault();
    const { username, password } = this.state;
    const { history, getProfile } = this.props;
    if (username === '' || password === '') {
      this.setState((prevState) => {
        return {
          isEmpty: true,
        };
      });
    } else {
      this.setState((prevState) => {
        return {
          isEmpty: false,
        };
      });
    }
    const request = { ...this.state };
    const headers = new Headers();
    headers.append('Content-Type', 'application/json');
    fetch('/api/login', {
      method: 'POST',
      body: JSON.stringify(request),
      headers,
    })
      .then((response) =>
        response.json().then((result) => ({ ok: response.ok, result }))
      )
      .then(({ ok, result }) => {
        // Failed logins come back as { error: '...' } from the server's error
        // handler; only a 200 carries the userId.
        if (!ok) {
          this.setState((prevState) => ({
            incorrectPassword:
              result.error === 'You entered an incorrect password.',
            wrongUsername: result.error === 'No user found with that username.',
          }));
          if (result.error) console.error(result.error);
        } else {
          this.setState((prevState) => ({
            incorrectPassword: false,
            wrongUsername: false,
          }));
          getProfile(result);
          history.push(`/home/${result}`);
        }
      })
      .catch((err) => console.error(err.message));
  }

  render() {
    return (
      <React.Fragment>
        <header className="container-fluid mb-4">
          <div className="row">
            <div className="col-12 text-center">
              <picture>
                <source srcSet="/images/login.webp" type="image/webp" />
                <source srcSet="/images/login.png" type="image/png" />
                <img
                  src="/images/login.png"
                  alt="Pentagram"
                  className="mb-3 login-heading"
                />
              </picture>
              <h1 className="text-center mt-4 mb-4">Welcome to Metalink</h1>
              <h4 className="text-center">Your link to all things metal!</h4>
            </div>
          </div>
        </header>
        <form className="mx-auto login-form">
          <div className="form-row" style={{ height: '87px' }}>
            <div className="form-group col-12">
              <label htmlFor="username">Username</label>
              <input
                type="text"
                id="username"
                name="username"
                className="form-control"
                onChange={this.handleChange}
                value={this.state.username}
              />
              <div className="mb-4 pb-4">
                {this.state.wrongUsername ? (
                  <p className="text-danger text-center mb-0 pb-0">
                    No user found with that username.
                  </p>
                ) : (
                  ''
                )}
              </div>
            </div>
          </div>
          <div className="form-row" style={{ height: '75px' }}>
            <div className="form-group col-12">
              <label htmlFor="password">Password</label>
              <input
                type="password"
                id="password"
                name="password"
                className="form-control"
                onChange={this.handleChange}
                value={this.state.password}
              />
              <div className="mb-4 pb-4">
                {this.state.incorrectPassword ? (
                  <p className="text-danger text-center mb-0 pb-0">
                    You entered an incorrect password.
                  </p>
                ) : (
                  ''
                )}
              </div>
            </div>
          </div>
          <div className="form-row text-center">
            <div className="form-group col-12">
              <button
                type="submit"
                name="submit"
                onClick={this.handleSubmit}
                className="btn btn-primary mt-4"
              >
                Sign In
              </button>
            </div>
          </div>
        </form>
        <footer>
          <Link className="mt-5 pt-5 text-center" to="/signup">
            <h6>Sign up for an account here</h6>
          </Link>
          <Link className="text-center" to="/email">
            <h6>Reset your password here</h6>
          </Link>
        </footer>
      </React.Fragment>
    );
  }
}

export default withRouter(LoginPage);
